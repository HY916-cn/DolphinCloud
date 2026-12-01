-- 现金付出的上限 (audit 2026-12-01 Must #2, PHASE-2.md §4): a payout in cash (取款, 兑换找零, 现金放款) is at most
-- 100,000 HTB, as cash_plan's, so the notes are worked out (box_change: the amount × the denominations steps) in bounded
-- time and memory. Above it the business is refused before any notes are worked out: INVALID_AMOUNT
-- ({"amount": the payout, "max": 100000}); for 兑换 the payout is the change, what was received less what is due.

-- pay_out as in 20261225000000_cash_box_change.sql, at most 100,000 HTB.
create or replace function app_private.pay_out(p_user uuid, p_amount integer, p_in jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_box jsonb := app_private.duty_box(p_user);
  v_plan jsonb;
begin
  if p_amount > 100000 then
    perform app_private.fail('INVALID_AMOUNT', jsonb_build_object('amount', p_amount, 'max', 100000));
  end if;
  if v_box is null then
    return app_private.make_change(p_amount);
  end if;
  v_plan := app_private.box_change(app_private.cash_add(v_box, p_in), p_amount);
  if (v_plan ->> 'short')::integer > 0 then
    perform app_private.fail('CHANGE_UNAVAILABLE', jsonb_build_object('amount', p_amount) || (v_plan - 'counts'));
  end if;
  return v_plan -> 'counts';
end
$$;
