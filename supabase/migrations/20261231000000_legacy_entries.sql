-- 旧台账明细 (PHASE-2.md §14.2, §15; PHASE-1.md §6.5, §9.3): the paper ledger's own deposits and withdrawals, shown under
-- a student's `opening` and kept apart from txns, so no balance, cash, interest, risk, credit score, report or check
-- reads them. They add up to the opening: the opening stays the one source of the balance. Written by
-- `dolphin import-history` only, never changed.

create table public.legacy_entries (
  id          uuid primary key default gen_random_uuid(),
  student_no  text not null references public.students(student_no),
  occurred_on date not null,                  -- 台账上的日期（上海时间，只有日期）
  kind        text not null check (kind in ('deposit', 'withdraw')),
  amount      integer not null check (amount > 0), -- HTB；定期按本金
  handler     text,                           -- 台账上的经办人，原样，不对应系统账号
  book_no     text,                           -- 册号
  source_row  integer not null unique check (source_row > 0), -- 台账行号
  created_at  timestamptz not null default now()
);
create index on public.legacy_entries (student_no, occurred_on, source_row);
create trigger audit after insert or update or delete on public.legacy_entries for each row execute function app_private.audit_row();
create trigger append_only before update or delete on public.legacy_entries for each row execute function app_private.append_only();
create trigger append_only_truncate before truncate on public.legacy_entries for each statement execute function app_private.append_only();
alter table public.legacy_entries enable row level security;
grant select on public.legacy_entries to authenticated;
-- As txns: the student their own, the accountant, president and bank admin all; the teller through legacy_entries_of.
create policy read on public.legacy_entries for select to authenticated using (
  student_no = (select app_private.my_student_no())
  or (select app_private.has_role('accountant')) or (select app_private.has_role('teacher')));

-- A student's entries by date, then ledger row: [{"source_row","occurred_on","kind","amount","handler","book_no"}].
-- The student their own (p_student_no null or theirs), the teller, accountant, president and bank admin anyone's.
create function public.legacy_entries_of(p_student_no text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_no text := app_private.my_student_no();
begin
  if p_student_no is null or p_student_no is not distinct from v_no then
    if v_no is null then
      perform app_private.fail('FORBIDDEN', '{"roles":["student"]}', '42501');
    end if;
  else
    perform app_private.require_role('teller', 'accountant', 'teacher');
    v_no := p_student_no;
    if not exists (select 1 from public.students where student_no = v_no) then
      perform app_private.fail('STUDENT_NOT_FOUND');
    end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('source_row', e.source_row, 'occurred_on', e.occurred_on, 'kind', e.kind,
      'amount', e.amount, 'handler', e.handler, 'book_no', e.book_no) order by e.occurred_on, e.source_row)
    from public.legacy_entries e where e.student_no = v_no), '[]');
end
$$;
revoke all on function public.legacy_entries_of(text) from public, anon;
grant execute on function public.legacy_entries_of(text) to authenticated;

-- p_rows: [{source_row, student_no, kind, date, amount, handler, book_no}]; kind deposit / withdraw, date 'YYYY-MM-DD',
-- amount 1..1000000, handler and book_no text of up to 50 characters or null. The whole batch is checked first; a bad
-- row fails it all: INVALID_INPUT {row, field} (a field not so, source_row repeated in the batch or already another
-- student's, a date after the student's opening, or after today for a student with none), STUDENT_NOT_FOUND {row}.
-- A student with entries already is skipped whole. For each other student, deposits less withdrawals must be the amount
-- of their opening (0 with none, or with one reversed), else LEGACY_TOTAL_MISMATCH {students: [{student_no, total,
-- opening}]} lists them all. No txn, balance, alert, interest or credit score is touched. p_check: check and count only.
-- Returns {"check", "students", "rows", "skipped", "skipped_student_nos"}.
create function app_private.import_history(p_rows jsonb, p_check boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_check boolean := coalesce(p_check, false);
  v_row jsonb;
  v_index integer := 0;
  v_date date;
  v_text text;
  v_bad jsonb;
  v_skipped text[];
  v_students integer;
  v_rows integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    perform app_private.fail('INVALID_INPUT', '{"field":"rows"}');
  end if;
  -- Imports take turns, and wait for import_openings (and run_daily) as it waits for them.
  perform 1 from public.job_runs where job = 'daily' for update;
  lock table public.legacy_entries in share row exclusive mode;
  -- A call before in the same transaction (a check, then the import) leaves its tables until the commit.
  if to_regclass('pg_temp.import_history_rows') is not null then
    drop table pg_temp.import_history_rows;
  end if;
  if to_regclass('pg_temp.import_history_openings') is not null then
    drop table pg_temp.import_history_openings;
  end if;
  create temporary table import_history_rows (
    k integer primary key, source_row integer, student_no text, kind text, occurred_on date, amount integer,
    handler text, book_no text) on commit drop;
  create index on pg_temp.import_history_rows (source_row);
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    if not app_private.json_int_between(v_row -> 'source_row', 1, 2147483647) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'source_row'));
    end if;
    if exists (select 1 from pg_temp.import_history_rows where source_row = (v_row ->> 'source_row')::numeric) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'source_row'));
    end if;
    if jsonb_typeof(v_row -> 'student_no') is distinct from 'string' or trim(v_row ->> 'student_no') = '' then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'student_no'));
    end if;
    if jsonb_typeof(v_row -> 'kind') is distinct from 'string' or v_row ->> 'kind' not in ('deposit', 'withdraw') then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'kind'));
    end if;
    v_date := null;
    v_text := case when jsonb_typeof(v_row -> 'date') = 'string' then v_row ->> 'date' end;
    if v_text ~ '^\d{4}-\d{2}-\d{2}$' then
      begin
        v_date := v_text::date;
      exception when others then
        v_date := null;
      end;
    end if;
    if v_date is null then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'date'));
    end if;
    if not app_private.json_int_between(v_row -> 'amount', 1, 1000000) then
      perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'amount'));
    end if;
    foreach v_text in array array['handler', 'book_no'] loop
      if coalesce(jsonb_typeof(v_row -> v_text), 'null') not in ('null', 'string') or length(trim(v_row ->> v_text)) > 50 then
        perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', v_text));
      end if;
    end loop;
    insert into pg_temp.import_history_rows values (v_index, (v_row ->> 'source_row')::numeric, trim(v_row ->> 'student_no'),
      v_row ->> 'kind', v_date, (v_row ->> 'amount')::numeric, nullif(trim(v_row ->> 'handler'), ''),
      nullif(trim(v_row ->> 'book_no'), ''));
  end loop;
  select min(r.k) into v_index from pg_temp.import_history_rows r
  where not exists (select 1 from public.students s where s.student_no = r.student_no);
  if v_index is not null then
    perform app_private.fail('STUDENT_NOT_FOUND', jsonb_build_object('row', v_index));
  end if;
  v_skipped := array(select r.student_no from pg_temp.import_history_rows r
    where exists (select 1 from public.legacy_entries e where e.student_no = r.student_no)
    group by r.student_no order by min(r.k));
  delete from pg_temp.import_history_rows where student_no = any(v_skipped);
  -- Each student's opening: its date bounds the entries, its amount (if it stands) is what they add up to.
  create temporary table import_history_openings on commit drop as
    select s.student_no, coalesce(app_private.cn_date(t.created_at), app_private.cn_date(now())) as opened_on,
      coalesce(case when t.status = 'normal' then t.amount end, 0) as opening
    from (select distinct student_no from pg_temp.import_history_rows) s
    left join public.txns t on t.student_no = s.student_no and t.type = 'opening';
  select min(r.k) into v_index from pg_temp.import_history_rows r join pg_temp.import_history_openings o using (student_no)
  where r.occurred_on > o.opened_on;
  if v_index is not null then
    perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'date'));
  end if;
  select min(r.k) into v_index from pg_temp.import_history_rows r join public.legacy_entries e using (source_row);
  if v_index is not null then
    perform app_private.fail('INVALID_INPUT', jsonb_build_object('row', v_index, 'field', 'source_row'));
  end if;
  select jsonb_agg(jsonb_build_object('student_no', x.student_no, 'total', x.total, 'opening', x.opening) order by x.student_no)
  into v_bad from (
    select o.student_no, o.opening,
      sum(case when r.kind = 'deposit' then r.amount else -r.amount end) as total
    from pg_temp.import_history_rows r join pg_temp.import_history_openings o using (student_no)
    group by o.student_no, o.opening) x
  where x.total <> x.opening;
  if v_bad is not null then
    perform app_private.fail('LEGACY_TOTAL_MISMATCH', jsonb_build_object('students', v_bad));
  end if;
  select count(distinct student_no), count(*) into v_students, v_rows from pg_temp.import_history_rows;
  if not v_check then
    insert into public.legacy_entries (student_no, occurred_on, kind, amount, handler, book_no, source_row)
    select student_no, occurred_on, kind, amount, handler, book_no, source_row from pg_temp.import_history_rows order by student_no, k;
    perform app_private.log_system('ledger.history',
      jsonb_build_object('students', v_students, 'rows', v_rows, 'skipped', to_jsonb(v_skipped)));
  end if;
  return jsonb_build_object('check', v_check, 'students', v_students, 'rows', v_rows, 'skipped', cardinality(v_skipped),
    'skipped_student_nos', to_jsonb(v_skipped));
end
$$;
revoke all on function app_private.import_history(jsonb, boolean) from public, anon, authenticated;
