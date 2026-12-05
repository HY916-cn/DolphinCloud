-- Weekly rate anchors of the past weeks and 张小明's interest, as the weekly jobs would have left them.
begin;
do $$
declare
  m date := date_trunc('week', now() at time zone 'Asia/Shanghai')::date;
  p jsonb := '{"initial":2,"ratio_target":30,"ratio_step":10,"growth_target":2,"growth_step":1,"weight":0.25,"max_adjust":0.5,"min":1,"max":4}';
  a numeric[] := array[1.5, 1.75, 2.25, 2.5, 2.25, 1.75, 2, 2];
  i int;
begin
  for i in 1..8 loop
    insert into public.rate_weeks (week_start, prev_anchor, deposits, loans, ratio, growth, adjust, anchor, params)
    values (m - (8 - i) * 7, coalesce(a[i - 1], 2), 9000 + i * 520, 1800 + i * 310, 20 + i * 2, 2, a[i] - coalesce(a[i - 1], 2), a[i], p);
  end loop;
  for i in 0..20 loop
    insert into public.interest_accruals (student_no, day, balance, rate, centi)
    values ('20260001', m - 21 + i, 1180 + i * 5, 2, round((1180 + i * 5) * 2 / 7.0)::int);
  end loop;
  perform app_private.settle_interest((m - 14)::timestamp at time zone 'Asia/Shanghai');
  perform app_private.settle_interest((m - 7)::timestamp at time zone 'Asia/Shanghai');
  perform app_private.settle_interest(m::timestamp at time zone 'Asia/Shanghai');
end
$$;
commit;
