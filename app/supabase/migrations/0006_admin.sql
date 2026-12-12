-- 운영자(관리자) 화면용. profiles.role = 'admin' 인 사람만 결과를 받아요.
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function admin_overview()
returns table (seniors int, owners int, stores int, open_jobs int, applications int, completed int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from profiles where role = 'senior')::int,
    (select count(*) from profiles where role = 'owner')::int,
    (select count(*) from stores)::int,
    (select count(*) from jobs where status = 'open' and date >= current_date)::int,
    (select count(*) from applications)::int,
    (select count(*) from applications where status = 'completed')::int
  where is_admin();
$$;

grant execute on function is_admin(), admin_overview(), admin_dropoff_signals() to authenticated;
