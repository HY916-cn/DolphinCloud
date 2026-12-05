-- The back office as after a term of business: the bank's notes counted in, and the deposits of the past 11 weeks, so
-- 总览 shows 兑付能力 above the line and 12 weeks of 每周业务笔数. Throwaway container only: the moved dates skip the
-- append-only trigger in replica mode.
begin;
do $$
declare
  v_teacher uuid := (select id from public.profiles where login_id = 'admin');
  v_teller uuid := (select id from public.profiles where login_id = 'teller01');
  m date := date_trunc('week', now() at time zone 'Asia/Shanghai')::date;
  counts int[] := array[17, 15, 13, 14, 11, 12, 9, 10, 7, 8, 6]; -- 1 to 11 weeks ago
  nos text[] := array['20260012', '20260013', '20260014', '20260015', '20260016', '20260017', '20260018', '20260019', '20260020'];
  i int; j int; v_id uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher)::text, true);
  perform public.record_currency(gen_random_uuid(), 'baseline', '{"10":420,"5":160}', app_private.cn_date(now()) - 1);
  perform set_config('request.jwt.claims', json_build_object('sub', v_teller)::text, true);
  for i in 1..11 loop
    for j in 1..counts[i] loop
      v_id := (public.deposit(gen_random_uuid(), nos[1 + (i * 7 + j) % 9], '{"5":1}') ->> 'id')::uuid;
      set local session_replication_role = replica;
      update public.txns set created_at = (m - 7 * i + j % 5)::timestamp at time zone 'Asia/Shanghai' + interval '12 hours' + j * interval '7 minutes'
      where id = v_id;
      set local session_replication_role = origin;
    end loop;
  end loop;
end
$$;
commit;
