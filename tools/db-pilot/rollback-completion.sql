-- Rollback only the checkout-date guard. Does not change reservations.
begin;
set local lock_timeout = '2s';
drop trigger if exists guard_stay_completion_date on public.quote_requests;
drop function if exists public.guard_stay_completion_date();
commit;
