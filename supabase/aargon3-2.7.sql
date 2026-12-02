-- aARgon3 2.7: Synthara v28 Jubilance, aARgon3's own assistant (staff in the terminal, customers on the store).
-- Run once in the aARgon3 & Mexel Backend project's SQL Editor, after aargon3-2.6.sql. Safe to run again.
--   • a3_stats(manager): counts and totals only. No names, emails, order numbers, shifts or redemption details ever
--     leave this function, so Synthara can't repeat what it never gets.
--   • a3_ai_take: Synthara's daily limit per staff member / per visitor (hashed network address).

create or replace function public.a3_version() returns text language sql immutable as $$ select '2.7.0' $$;

create table if not exists public.ai_usage (
  who text not null,           -- 'staff:<nexus user id>' or 'ip:<sha-256>'
  ai text not null default 'synthara',
  day date not null default (now() at time zone 'America/New_York')::date,
  n integer not null default 0,
  primary key (who, ai, day)
);
alter table public.ai_usage enable row level security;   -- no policies: only the functions (service role) touch it
revoke all on public.ai_usage from anon, authenticated;

create or replace function public.a3_ai_take(p_who text, p_limit int, p_ai text default 'synthara') returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/New_York')::date; used int;
begin
  if p_limit is null or p_limit < 1 then return jsonb_build_object('ok', false, 'left', 0, 'limit', 0); end if;
  insert into ai_usage (who, ai, day, n) values (left(p_who, 120), p_ai, d, 0) on conflict do nothing;
  update ai_usage set n = n + 1 where who = left(p_who, 120) and ai = p_ai and day = d and n < p_limit returning n into used;
  delete from ai_usage where day < d - 7;
  if used is null then return jsonb_build_object('ok', false, 'left', 0, 'limit', p_limit); end if;
  return jsonb_build_object('ok', true, 'left', p_limit - used, 'limit', p_limit);
end $$;

create or replace function public.a3_ai_usage_today(p_ai text default 'synthara') returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('questions', coalesce(sum(n), 0), 'staff', count(*) filter (where who like 'staff:%'), 'visitors', count(*) filter (where who like 'ip:%'))
  from ai_usage where ai = p_ai and day = (now() at time zone 'America/New_York')::date
$$;

-- what Synthara may know about the business: aggregates only. Revenue only for managers.
create or replace function public.a3_stats(p_manager boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := 'America/New_York';
  live text[] := array['ACTIVE', 'PAID', 'COMPLETED', 'PAUSED'];
  gone text[] := array['REFUNDED', 'VOID', 'DELETED'];
  r jsonb;
begin
  with o as (select *, public.a3_amount(x) as amt from orders x where upper(coalesce(x.status, '')) <> all(gone)),
  act as (select * from o where upper(o.status) = any(live))
  select jsonb_build_object(
    'as_of', to_char(now() at time zone tz, 'YYYY-MM-DD HH24:MI') || ' Eastern',
    'orders', jsonb_build_object(
      'total', (select count(*) from o),
      'active', (select count(*) from act),
      'by_status', (select coalesce(jsonb_object_agg(s, n), '{}') from (select upper(coalesce(status, 'UNKNOWN')) s, count(*) n from o group by 1) z),
      'active_by_plan', (select coalesce(jsonb_object_agg(s, n), '{}') from (select coalesce(nullif(plan_type, ''), 'Unknown') s, count(*) n from act group by 1) z),
      'active_by_tier', (select coalesce(jsonb_object_agg(s, n), '{}') from (select initcap(coalesce(nullif(tier, ''), 'unknown')) s, count(*) n from act group by 1) z),
      'active_by_region', (select coalesce(jsonb_object_agg(s, n), '{}') from (select 'Region ' || coalesce(nullif(region, ''), '?') s, count(*) n from act group by 1) z),
      'active_by_billing', (select coalesce(jsonb_object_agg(s, n), '{}') from (select case when billing = 'year' then 'yearly' when billing = 'month' then 'monthly' else coalesce(billing, 'one-time') end s, count(*) n from act group by 1) z),
      'subscriptions', (select count(*) from act where stripe_subscription_id is not null),
      'paused', (select count(*) from o where upper(status) = 'PAUSED'),
      'gifts_waiting', (select count(*) from o where upper(status) = 'GIFT'),
      'cancelling_at_period_end', (select count(*) from act where cancel_at is not null),
      'new_today', (select count(*) from o where (created_at at time zone tz)::date = (now() at time zone tz)::date),
      'new_7_days', (select count(*) from o where created_at > now() - interval '7 days'),
      'new_30_days', (select count(*) from o where created_at > now() - interval '30 days'),
      'with_deals', (select count(*) from o where jsonb_typeof(deals) = 'array' and jsonb_array_length(deals) > 0),
      'with_codes', (select count(*) from o where nullif(promo_code, '') is not null),
      'linked_nexus_accounts', (select count(*) from o where apoji is not null)),
    'popular', jsonb_build_object(
      'plan', (select plan_type from act group by plan_type order by count(*) desc, plan_type limit 1),
      'tier', (select initcap(tier) from act group by tier order by count(*) desc, tier limit 1),
      'region', (select 'Region ' || region from act where region is not null group by region order by count(*) desc limit 1),
      'plan_tier_30_days', (select coalesce(plan_type, '?') || ' ' || initcap(coalesce(tier, '?')) from o where created_at > now() - interval '30 days' group by plan_type, tier order by count(*) desc limit 1)),
    'revenue', case when p_manager then jsonb_build_object(
      'all_time', round((select coalesce(sum(amt), 0) from o) + (select coalesce(sum(amount_cents), 0) / 100.0 from payments where kind <> 'first'), 2),
      'today', round((select coalesce(sum(amt), 0) from o where (created_at at time zone tz)::date = (now() at time zone tz)::date)
        + (select coalesce(sum(amount_cents), 0) / 100.0 from payments where kind <> 'first' and (paid_at at time zone tz)::date = (now() at time zone tz)::date), 2),
      'last_7_days', round((select coalesce(sum(amt), 0) from o where created_at > now() - interval '7 days')
        + (select coalesce(sum(amount_cents), 0) / 100.0 from payments where kind <> 'first' and paid_at > now() - interval '7 days'), 2),
      'this_month', round((select coalesce(sum(amt), 0) from o where date_trunc('month', created_at at time zone tz) = date_trunc('month', now() at time zone tz))
        + (select coalesce(sum(amount_cents), 0) / 100.0 from payments where kind <> 'first' and date_trunc('month', paid_at at time zone tz) = date_trunc('month', now() at time zone tz)), 2),
      'renewals_30_days', round((select coalesce(sum(amount_cents), 0) / 100.0 from payments where kind <> 'first' and paid_at > now() - interval '30 days'), 2),
      'average_order', round((select coalesce(avg(amt), 0) from o where amt > 0), 2),
      'monthly_recurring', round((select coalesce(sum(case when billing = 'year' then amt / 12 else amt end), 0) from act where stripe_subscription_id is not null and upper(status) <> 'PAUSED'), 2),
      'by_plan_30_days', (select coalesce(jsonb_object_agg(s, v), '{}') from (select coalesce(plan_type, '?') s, round(sum(amt), 2) v from o where created_at > now() - interval '30 days' group by 1) z),
      'monthly_goal', (select (value->>'monthly_revenue')::numeric from settings where key = 'goals'))
      else jsonb_build_object('note', 'Revenue figures are for managers.') end,
    'custom_orders', jsonb_build_object(
      'waiting', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from quotes where status in ('requested', 'draft', 'sent') group by 1) z),
      'waiting_over_3_days', (select count(*) from quotes where status in ('requested', 'draft', 'sent') and created_at < now() - interval '3 days'),
      'paid_30_days', (select count(*) from quotes where status = 'paid' and created_at > now() - interval '30 days')),
    'promotions', jsonb_build_object(
      'live_codes', (select count(*) from promotions where is_active and (end_date is null or end_date > now()) and (start_date is null or start_date <= now()) and (usage_limit is null or coalesce(used_count, 0) < usage_limit)),
      'codes_used_30_days', (select count(*) from orders where nullif(promo_code, '') is not null and created_at > now() - interval '30 days'),
      'ending_within_7_days', (select count(*) from promotions where is_active and end_date between now() and now() + interval '7 days')),
    'deals', jsonb_build_object(
      'live', (select count(*) from deals where active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())),
      'uses', (select coalesce(sum(used_count), 0) from deals)),
    'referrals', jsonb_build_object('total', (select count(*) from referrals), 'last_30_days', (select count(*) from referrals where created_at > now() - interval '30 days')),
    'checkout_reminders', jsonb_build_object('sent_30_days', (select count(*) from abandoned where emailed_at > now() - interval '30 days'), 'came_back', (select count(*) from abandoned where recovered)),
    'stores', jsonb_build_object('total', (select count(*) from stores), 'open', (select count(*) from stores where active))
  ) into r;
  return r;
end $$;

do $$ declare f text; begin
  foreach f in array array['a3_ai_take(text, int, text)', 'a3_ai_usage_today(text)', 'a3_stats(boolean)', 'a3_version()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
