-- aARgon3 2.7: Synthara's stats (aggregates only) and daily limit. Runs after checks-2.6.sql.
\set ON_ERROR_STOP 1
do $$
declare s jsonb; e jsonb; t jsonb; txt text;
begin
  assert a3_version() = '2.7.0', 'version';
  perform a3_record_order('{"order_id":"STATS000-0001","stripe_session_id":"cs_stats1","plan_type":"Business","tier":"pro","billing":"month","amount_cents":14900,"customer_email":"secret.person@northwind.co","customer_name":"Secret Person","status":"ACTIVE","region":"B"}');
  s := a3_stats(true); e := a3_stats(false);
  assert (s->'orders'->>'active')::int >= 1 and s->'orders'->'active_by_plan' ? 'Business', 'counts';
  assert (s->'revenue'->>'all_time')::numeric >= 149, 'revenue for managers';
  assert e->'revenue'->>'note' is not null and not (e->'revenue' ? 'all_time'), 'no revenue for employees';
  txt := s::text || e::text;
  assert position('secret' in lower(txt)) = 0 and position('STATS000' in txt) = 0 and position('@' in txt) = 0, 'no names, emails or order numbers';
  t := a3_ai_take('staff:u1', 2); assert (t->>'ok')::boolean and (t->>'left')::int = 1, 'take 1';
  t := a3_ai_take('staff:u1', 2); assert (t->>'left')::int = 0, 'take 2';
  t := a3_ai_take('staff:u1', 2); assert not (t->>'ok')::boolean, 'limit';
  assert (a3_ai_take('ip:abc', 2)->>'ok')::boolean, 'others unaffected';
  assert (a3_ai_usage_today()->>'questions')::int = 3, 'usage today';
end $$;
set role anon;
do $$ begin
  begin perform a3_stats(true); assert false, 'anon stats'; exception when insufficient_privilege then null; end;
  begin perform a3_ai_take('x', 5); assert false, 'anon take'; exception when insufficient_privilege then null; end;
  begin perform 1 from ai_usage; assert false, 'anon table'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ALL 2.7 CHECKS PASSED' as result;
