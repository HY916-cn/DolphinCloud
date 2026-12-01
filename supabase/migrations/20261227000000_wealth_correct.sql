-- 更正行情 (PHASE-2.md §10.10): the fetch refuses a source whose new day moves more than ±50% from the day before (as
-- record_wealth_day's bounds), so dolphin jobs fetch tries the next one; and the bank admin corrects a day already
-- recorded (or taken as closed) with correct_wealth_day: the day's close or change, the next day's change that follows
-- from it, the product's net values from that day on and the value of each holding open on it. A correction that moves a
-- net value some holding was bought or sold at (买入、卖出、平仓) is refused (WEALTH_DAY_USED): that is for 调账.

-- 行情和净值 change only through a correction: the update is let through while app.wealth_correct is on, which only
-- app_private.correct_wealth_day sets (no one else writes these tables).
create function app_private.wealth_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('app.wealth_correct', true) = 'on' then
    return new;
  end if;
  raise exception '% rows cannot be changed or deleted', tg_table_name using errcode = '42501';
end
$$;
drop trigger append_only on public.wealth_days;
create trigger append_only before update or delete on public.wealth_days for each row execute function app_private.wealth_append_only();
drop trigger append_only on public.wealth_navs;
create trigger append_only before update or delete on public.wealth_navs for each row execute function app_private.wealth_append_only();

-- record_wealth_days as in 20261220000000_wealth_late_day.sql: a new day whose change from the close before it in the
-- list is beyond ±50% means the source is wrong; nothing is written from it and the next source is tried.
create or replace function app_private.record_wealth_days(p_product text, p_source text, p_body jsonb, p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := app_private.setting('wealth_params');
  v_symbol text := (select p ->> 'symbol' from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p where p ->> 'key' = p_product);
  v_rows jsonb;
  v_new jsonb;
  v_bad jsonb;
  v_n integer;
begin
  if v_symbol is null then
    raise exception 'no product %', p_product;
  end if;
  v_rows := case p_source
    when 'tencent' then (select jsonb_agg(jsonb_build_array(e ->> 0, e ->> 2))
      from jsonb_array_elements(coalesce(p_body -> 'data' -> v_symbol -> 'day', p_body -> 'data' -> v_symbol -> 'qfqday')) e)
    when 'sina' then (select jsonb_agg(jsonb_build_array(left(e ->> 'day', 10), e ->> 'close')) from jsonb_array_elements(p_body) e)
    when 'eastmoney' then (select jsonb_agg(jsonb_build_array(split_part(e #>> '{}', ',', 1), split_part(e #>> '{}', ',', 2)))
      from jsonb_array_elements(p_body -> 'data' -> 'klines') e)
  end;
  if jsonb_typeof(v_rows) is distinct from 'array' then
    raise exception 'no daily closes of % from %', p_product, p_source;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('d', d, 'c', c, 'pc', pc, 'change', round(100 * c / pc - 100, 4)) order by d), '[]') into v_new
  from (select d, c, lag(c) over (order by d) as pc
        from (select (e ->> 0)::date as d, (e ->> 1)::numeric as c from jsonb_array_elements(v_rows) e) k) x
  where pc is not null and app_private.wealth_ready_at(p_product, d) <= p_at and c > 0 and pc > 0
    and not app_private.wealth_settled(p_product, d)
    and not exists (select 1 from public.wealth_days w where w.product = p_product and w.day = x.d);
  select e into v_bad from jsonb_array_elements(v_new) e where abs((e ->> 'change')::numeric) > 50 limit 1;
  if v_bad is not null then
    raise exception 'implausible close of % from % on %: % after %', p_product, p_source, v_bad ->> 'd', v_bad ->> 'c', v_bad ->> 'pc';
  end if;
  insert into public.wealth_days (product, day, close, prev_close, change, source, params)
  select p_product, (e ->> 'd')::date, (e ->> 'c')::numeric, (e ->> 'pc')::numeric, (e ->> 'change')::numeric, p_source, v_params
  from jsonb_array_elements(v_new) e
  on conflict do nothing;
  get diagnostics v_n = row_count;
  perform app_private.advance_wealth_navs(app_private.cn_date(p_at));
  return v_n;
end
$$;

-- The net value each holding of a product was bought or sold at (平仓 too) is of which day: the buy's (buy_nav_day; for a
-- holding bought before it was kept, the latest day by the day bought whose net value is the one bought at) and, closed,
-- the last day it was valued to. 理财 bought for a term follow 沪深 300's closes to the day they were valued to.
create function app_private.wealth_used_days(p_product text) returns table (id uuid, day date)
language sql stable security definer set search_path = '' as $$
  select h.id, coalesce(h.buy_nav_day, (select max(n.day) from public.wealth_navs n
    where n.product = h.product and n.day <= h.opened_on and n.nav = h.buy_nav), h.opened_on)
  from public.wealth_holdings h where h.product = p_product and h.buy_nav is not null and h.status <> 'reversed'
  union all
  select h.id, h.valued_to - 1 from public.wealth_holdings h
  where h.product = p_product and (h.buy_nav is not null and h.status in ('redeemed', 'liquidated') or h.weeks is not null and h.status <> 'reversed')
$$;
revoke all on function app_private.wealth_used_days(text) from public;

-- 更正行情 (§10.10) by p_operator, unchecked (the main session runs it from psql as the system user): a day of a product
-- recorded, or a weekday taken as closed, takes a close (p_close: the change from the close before it) or a change
-- (p_change: the close, when the close before it is known, follows). The next day recorded with the close before it
-- takes the new close and its change follows. Then the net values from the day are worked out again with each day's own
-- anchor, premium and multiplier; WEALTH_DAY_USED ({"product","day","nav_day","holdings"}, nav_day the first day whose
-- net value changes) when a holding was bought or sold at a net value of nav_day or later, nothing changed. Then the
-- value of every holding open of the product, and 平仓 at 0. Logs wealth.correct for each day changed. Returns the day,
-- the next day when it changed, nav_day (null: no net value changed) and the net values changed.
create function app_private.correct_wealth_day(p_product text, p_day date, p_close numeric, p_change numeric, p_note text,
  p_operator uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cap numeric := (app_private.setting('wealth_params') ->> 'cap')::numeric;
  v_old public.wealth_days;
  v_row public.wealth_days;
  v_next public.wealth_days;
  v_next_new public.wealth_days;
  v_close numeric;
  v_change numeric;
  v_used date;
  v_from date;
  v_nav numeric;
  v_day_change numeric;
  v_rate numeric;
  v_navs jsonb := '[]';
  n public.wealth_navs;
begin
  perform pg_advisory_xact_lock(hashtext('app_private.advance_wealth_navs'));
  if not exists (select 1 from jsonb_array_elements(app_private.setting('wealth_params') -> 'products') p where p ->> 'key' = p_product) then
    perform app_private.fail('INVALID_INPUT', '{"field":"product"}');
  end if;
  if p_day is null or extract(isodow from p_day) >= 6 then
    perform app_private.fail('INVALID_INPUT', '{"field":"day"}');
  end if;
  if (p_close is null) = (p_change is null) then
    perform app_private.fail('INVALID_INPUT', '{"field":"change"}');
  end if;
  if p_close is not null and (p_close <= 0 or p_close <> round(p_close, 4) or p_close >= 1e10) then
    perform app_private.fail('INVALID_INPUT', '{"field":"close"}');
  end if;
  if p_change is not null and (p_change <> round(p_change, 4) or p_change not between -50 and 50) then
    perform app_private.fail('INVALID_INPUT', '{"field":"change"}');
  end if;
  if nullif(trim(p_note), '') is null or length(trim(p_note)) > 200 then
    perform app_private.fail('INVALID_INPUT', '{"field":"note"}');
  end if;
  select * into v_old from public.wealth_days where product = p_product and day = p_day;
  if v_old.day is null and not app_private.wealth_settled(p_product, p_day) then
    perform app_private.fail('INVALID_INPUT', '{"field":"day"}');
  end if;
  if p_close is not null then
    if v_old.prev_close is null then
      perform app_private.fail('INVALID_INPUT', '{"field":"close"}');
    end if;
    v_close := p_close;
    v_change := round(100 * p_close / v_old.prev_close - 100, 4);
    if abs(v_change) > 50 then
      perform app_private.fail('INVALID_INPUT', '{"field":"close"}');
    end if;
  else
    v_change := p_change;
    v_close := round(v_old.prev_close * (1 + p_change / 100), 4);
  end if;
  v_used := (select max(day) from app_private.wealth_used_days(p_product));

  perform set_config('app.wealth_correct', 'on', true);
  if v_old.day is null then
    insert into public.wealth_days (product, day, change, source, note, params, created_by)
    values (p_product, p_day, v_change, 'manual', trim(p_note), app_private.setting('wealth_params'), p_operator)
    returning * into v_row;
  else
    update public.wealth_days set close = v_close, change = v_change, source = 'manual', note = trim(p_note), created_by = p_operator,
      created_at = now()
    where product = p_product and day = p_day returning * into v_row;
  end if;
  insert into public.audit_log (actor_id, action, target, before, after, ip, device_id, user_agent)
  values (p_operator, 'wealth.correct', 'wealth_days:' || p_product || ':' || p_day, to_jsonb(v_old) - 'params', to_jsonb(v_row) - 'params',
    trim(split_part(app_private.request_header('x-forwarded-for'), ',', 1)), app_private.request_header('x-device-id'),
    app_private.request_header('user-agent'));
  select * into v_next from public.wealth_days where product = p_product and day > p_day order by day limit 1;
  if v_old.close is not null and v_next.prev_close is not null and v_next.prev_close <> v_close then
    update public.wealth_days set prev_close = v_close,
      change = case when close is not null then round(100 * close / v_close - 100, 4) else change end
    where product = p_product and day = v_next.day returning * into v_next_new;
    insert into public.audit_log (actor_id, action, target, before, after, ip, device_id, user_agent)
    values (p_operator, 'wealth.correct', 'wealth_days:' || p_product || ':' || v_next.day, to_jsonb(v_next) - 'params',
      to_jsonb(v_next_new) - 'params', trim(split_part(app_private.request_header('x-forwarded-for'), ',', 1)),
      app_private.request_header('x-device-id'), app_private.request_header('user-agent'));
  end if;

  v_nav := (select nav from public.wealth_navs where product = p_product and day < p_day order by day desc limit 1);
  for n in select * from public.wealth_navs where product = p_product and day >= p_day order by day loop
    if n.change is null then          -- the first row, the starting 1
      v_nav := n.nav;
      continue;
    end if;
    v_day_change := app_private.wealth_day_change(p_product, n.day);
    v_rate := least(v_cap, greatest(-v_cap, round(app_private.day_base(n.anchor + n.premium) + n.multiplier * v_day_change, 4)));
    v_nav := round(v_nav * (1 + v_rate / 100), 6);
    if v_from is null and v_nav <> n.nav then
      v_from := n.day;
    end if;
    if (v_day_change, v_rate, v_nav) is distinct from (n.change, n.rate, n.nav) then
      update public.wealth_navs set change = v_day_change, rate = v_rate, nav = v_nav where product = p_product and day = n.day;
      v_navs := v_navs || jsonb_build_object('day', n.day, 'change', v_day_change, 'rate', v_rate, 'nav', v_nav, 'old_nav', n.nav);
    end if;
  end loop;
  perform set_config('app.wealth_correct', 'off', true);

  if v_from <= v_used or p_product = 'csi300' and exists (select 1 from public.wealth_holdings
      where weeks is not null and status <> 'reversed' and valued_to > p_day) then
    perform app_private.fail('WEALTH_DAY_USED', jsonb_build_object('product', p_product, 'day', p_day, 'nav_day', coalesce(v_from, p_day),
      'holdings', (select count(distinct u.id) from app_private.wealth_used_days(p_product) u where u.day >= coalesce(v_from, p_day))));
  end if;

  -- Every holding open of the product is valued again at the latest net value (revalue_wealth skips one valued to it).
  update public.wealth_holdings set valued_to = valued_to - 1 where product = p_product and status = 'open' and buy_nav is not null;
  perform app_private.revalue_wealth();
  perform app_private.liquidate_wealth(app_private.cn_date(now()));
  return jsonb_build_object('day', to_jsonb(v_row) - 'params', 'next', to_jsonb(v_next_new) - 'params', 'nav_day', v_from, 'navs', v_navs);
end
$$;
revoke all on function app_private.correct_wealth_day(text, date, numeric, numeric, text, uuid) from public;

-- 更正行情, the bank admin's (not the president's): app_private.correct_wealth_day by the caller.
create function public.correct_wealth_day(p_product text, p_day date, p_close numeric, p_change numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app_private.require_role('teacher');
begin
  perform app_private.forbid_president();
  return app_private.correct_wealth_day(p_product, p_day, p_close, p_change, p_note, v_me);
end
$$;
revoke execute on function public.correct_wealth_day(text, date, numeric, numeric, text) from public, anon;
grant execute on function public.correct_wealth_day(text, date, numeric, numeric, text) to authenticated;
