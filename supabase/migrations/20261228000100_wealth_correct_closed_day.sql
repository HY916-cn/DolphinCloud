-- 更正行情 on a weekday taken as closed (audit 2026-12-01 Must #1, PHASE-2.md §10.10): the day takes a close too, from
-- the latest close recorded before it, so the next day recorded, whose change was from that earlier close and so took
-- in the day's move already, is worked out again from the day's close (its change once, not twice). A close may now be
-- given for such a day as well. The accounts of the holdings open are locked before the holdings (Should #13).

-- correct_wealth_day as in 20261227000000_wealth_correct.sql: the close before the day is the one recorded with it or,
-- with none, the latest close before it; the day keeps both. The next day recorded follows whenever the day has a close.
create or replace function app_private.correct_wealth_day(p_product text, p_day date, p_close numeric, p_change numeric, p_note text,
  p_operator uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cap numeric := (app_private.setting('wealth_params') ->> 'cap')::numeric;
  v_old public.wealth_days;
  v_row public.wealth_days;
  v_next public.wealth_days;
  v_next_new public.wealth_days;
  v_close numeric;
  v_base numeric;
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
  -- The close before the day: as recorded with it, else (a weekday taken as closed, or entered by its change alone)
  -- the latest close recorded before it.
  v_base := coalesce(v_old.prev_close, (select close from public.wealth_days where product = p_product and day < p_day
    and close is not null order by day desc limit 1));
  if p_close is not null then
    if v_base is null then
      perform app_private.fail('INVALID_INPUT', '{"field":"close"}');
    end if;
    v_close := p_close;
    v_change := round(100 * p_close / v_base - 100, 4);
    if abs(v_change) > 50 then
      perform app_private.fail('INVALID_INPUT', '{"field":"close"}');
    end if;
  else
    v_change := p_change;
    v_close := round(v_base * (1 + p_change / 100), 4);
  end if;
  v_used := (select max(day) from app_private.wealth_used_days(p_product));

  perform set_config('app.wealth_correct', 'on', true);
  if v_old.day is null then
    insert into public.wealth_days (product, day, close, prev_close, change, source, note, params, created_by)
    values (p_product, p_day, v_close, v_base, v_change, 'manual', trim(p_note), app_private.setting('wealth_params'), p_operator)
    returning * into v_row;
  else
    update public.wealth_days set close = v_close, prev_close = v_base, change = v_change, source = 'manual', note = trim(p_note), created_by = p_operator,
      created_at = now()
    where product = p_product and day = p_day returning * into v_row;
  end if;
  insert into public.audit_log (actor_id, action, target, before, after, ip, device_id, user_agent)
  values (p_operator, 'wealth.correct', 'wealth_days:' || p_product || ':' || p_day, to_jsonb(v_old) - 'params', to_jsonb(v_row) - 'params',
    trim(split_part(app_private.request_header('x-forwarded-for'), ',', 1)), app_private.request_header('x-device-id'),
    app_private.request_header('user-agent'));
  select * into v_next from public.wealth_days where product = p_product and day > p_day order by day limit 1;
  if v_close is not null and v_next.prev_close is not null and v_next.prev_close <> v_close then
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

  -- Every holding open of the product is valued again at the latest net value (revalue_wealth skips one valued to it),
  -- their accounts locked first, as at the counter.
  perform app_private.lock_wealth_accounts();
  update public.wealth_holdings set valued_to = valued_to - 1 where product = p_product and status = 'open' and buy_nav is not null;
  perform app_private.revalue_wealth();
  perform app_private.liquidate_wealth(app_private.cn_date(now()));
  return jsonb_build_object('day', to_jsonb(v_row) - 'params', 'next', to_jsonb(v_next_new) - 'params', 'nav_day', v_from, 'navs', v_navs);
end
$$;
