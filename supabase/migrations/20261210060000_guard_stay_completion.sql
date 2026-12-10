-- A completed booking no longer consumes stock. Completing a future stay
-- must therefore be rejected, even if the caller bypasses the UI.
begin;
set local lock_timeout = '2s';
create or replace function public.guard_stay_completion_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' and old.status is distinct from new.status
    and (statement_timestamp() at time zone 'America/Havana')::date < new.check_out then
    raise exception 'stay_not_finished';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_stay_completion_date() from public, anon, authenticated;
drop trigger if exists guard_stay_completion_date on public.quote_requests;
create trigger guard_stay_completion_date before update of status on public.quote_requests
  for each row execute function public.guard_stay_completion_date();
commit;
