-- Run ONLY in the disposable guard CI database; no real records.
do $$
begin
  if current_database() <> 'viajes_guard_ci' then raise exception 'Disposable database only'; end if;
end;
$$;
create role anon;
create role authenticated;
create table public.quote_requests (id int primary key, status text not null, check_out date not null);
\ir ../../supabase/migrations/20261210060000_guard_stay_completion.sql
insert into public.quote_requests values (1,'confirmed',current_date+2),(2,'confirmed',current_date-2);
do $$
declare was_blocked boolean := false;
begin
  begin
    update public.quote_requests set status='completed' where id=1;
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'stay_not_finished' then raise; end if; was_blocked := true;
  end;
  if not was_blocked then raise exception 'future booking lost its unit'; end if;
  if (select status from public.quote_requests where id=1) <> 'confirmed' then raise exception 'future state changed'; end if;
  update public.quote_requests set status='completed' where id=2;
  if (select status from public.quote_requests where id=2) <> 'completed' then raise exception 'could not finish past stay'; end if;
end $$;
\ir rollback-completion.sql
do $$ begin
  if to_regprocedure('public.guard_stay_completion_date()') is not null then raise exception 'rollback incomplete'; end if;
  if (select count(*) from public.quote_requests) <> 2 then raise exception 'fixture rows missing'; end if;
end $$;
