-- 사장님 도구 (사용자 결정 2026-12-12): 사업자 확인, 세부 할 일, 5인 이상 가산수당, 첫 화면 미션, 출근 QR

-- 1) 가게: 5인 이상 여부, 사업자 확인 상태 (관리자만 바꿈)
alter table stores add column if not exists five_plus boolean not null default false;
alter table stores add column if not exists biz_status text not null default 'pending' check (biz_status in ('pending', 'verified', 'rejected'));
grant select (five_plus, biz_status) on stores to anon, authenticated;

create or replace function guard_biz_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.biz_status := 'pending';
  elsif new.biz_no is distinct from old.biz_no then
    new.biz_status := 'pending';
  else
    new.biz_status := old.biz_status;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_biz_status on stores;
create trigger trg_guard_biz_status before insert or update on stores for each row execute function guard_biz_status();

create or replace function admin_stores() returns table (id uuid, name text, category text, address text, biz_no text, biz_status text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.category, s.address, s.biz_no, s.biz_status from stores s where is_admin()
  order by (s.biz_status = 'pending') desc, s.name $$;

create or replace function admin_set_biz_status(p_store uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update stores set biz_status = p_status where id = p_store;
end $$;

-- 2) 공고: 세부 할 일, 5인 이상 여부(등록 때 가게 값으로 고정)
alter table jobs add column if not exists todos text[] not null default '{}' check (coalesce(array_length(todos, 1), 0) <= 6);
alter table jobs add column if not exists five_plus boolean not null default false;

create or replace function job_set_five_plus() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.five_plus := coalesce((select five_plus from stores where id = new.store_id), false);
  return new;
end $$;
drop trigger if exists trg_job_five_plus on jobs;
create trigger trg_job_five_plus before insert on jobs for each row execute function job_set_five_plus();

-- 3) 급여: 5인 이상이면 야간(22~06시)·8시간 넘는 연장 50% 가산 (앱 src/domain/fees.ts 와 같은 계산)
create or replace function job_pay(p_wage int, p_start time, p_end time, p_five boolean) returns int
language sql immutable as $$
  select floor(p_wage * (m + case when p_five then 0.5 * (n + greatest(m - 480, 0)) else 0 end) / 60.0)::int
  from (select extract(epoch from (p_end - p_start)) / 60 as m,
               greatest(0, extract(epoch from (least(p_end, time '06:00') - p_start)) / 60)
             + greatest(0, extract(epoch from (p_end - greatest(p_start, time '22:00'))) / 60) as n) x $$;

create or replace function wage_statement(p_store uuid, p_month date)
returns table (senior_id uuid, senior_name text, work_days int, total_wage int, income_tax int, local_tax int)
language sql security definer set search_path = public as $$
  with d as (
    select a.senior_id, p.name, job_pay(j.hourly_wage, j.start_time, j.end_time, j.five_plus) as wage
    from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
    join profiles p on p.id = a.senior_id
    where s.id = p_store and s.owner_id = auth.uid() and a.status = 'completed'
      and date_trunc('month', j.date) = date_trunc('month', p_month)
  )
  select senior_id, name, count(*)::int, sum(wage)::int,
         sum(daily_income_tax(wage))::int, sum(floor(daily_income_tax(wage) * 0.1))::int
  from d group by senior_id, name;
$$;

create or replace function complete_application(p_app uuid, p_method payout_method_t default 'direct') returns void
language plpgsql security definer set search_path = public as $$
declare v_wage int; v_fee int;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select job_pay(j.hourly_wage, j.start_time, j.end_time, j.five_plus) into v_wage
    from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  v_fee := least(floor(v_wage * 0.1 / 10) * 10, 5000);
  update applications set status = 'completed' where id = p_app and status in ('checked_in', 'checked_out');
  insert into settlements (application_id, method, wage, fee, state)
  values (p_app, p_method, v_wage, v_fee, case when p_method = 'direct' then 'waiting_owner_transfer'::settlement_state_t else 'held'::settlement_state_t end)
  on conflict (application_id) do nothing;
end $$;

create or replace function my_earnings(p_month date) returns table (cnt int, total int)
language sql security definer set search_path = public as $$
  select count(*)::int, coalesce(sum(job_pay(j.hourly_wage, j.start_time, j.end_time, j.five_plus)), 0)::int
  from applications a join jobs j on j.id = a.job_id
  where a.senior_id = auth.uid() and a.status = 'completed' and date_trunc('month', j.date) = date_trunc('month', p_month) $$;

-- 4) 첫 화면 미션: 공고 수, 확정한 사람 수
create or replace function owner_progress(p_store uuid) returns table (jobs int, confirmed int)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from jobs j where j.store_id = s.id),
         (select count(*)::int from applications a join jobs j on j.id = a.job_id
           where j.store_id = s.id and a.status in ('confirmed','checked_in','checked_out','completed'))
  from stores s where s.id = p_store and s.owner_id = auth.uid() $$;

-- 5) 출근 QR: 사장님은 자기 가게 QR 값을 받고, 일하는 분은 휴대폰 카메라로 찍어 출근
create or replace function my_store_qr(p_store uuid) returns text
language sql stable security definer set search_path = public as $$
  select checkin_secret from stores where id = p_store and owner_id = auth.uid() $$;

create or replace function check_in_by_qr(p_store uuid, p_secret text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_app uuid;
begin
  select a.id into v_app from applications a join jobs j on j.id = a.job_id
   where a.senior_id = auth.uid() and j.store_id = p_store and a.status = 'confirmed'
     and j.date = (now() at time zone 'Asia/Seoul')::date
   order by j.start_time limit 1;
  if v_app is null then raise exception '오늘 이 가게에서 확정된 일이 없어요'; end if;
  perform check_in(v_app, null, null, p_secret);
  return v_app;
end $$;

grant execute on function admin_stores(), admin_set_biz_status(uuid, text), job_pay(int, time, time, boolean),
  owner_progress(uuid), my_store_qr(uuid), check_in_by_qr(uuid, text) to authenticated;
