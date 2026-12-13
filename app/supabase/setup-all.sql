-- 감자일손 DB 한 번에 설정 (0001~0004). Supabase SQL Editor에 붙여 넣고 Run

-- ===== 0001_init.sql =====
-- 감자일손 MVP 스키마 (Supabase / Postgres)
-- 원칙
--  1) 연락처는 사장님이 확정한 뒤에만 서로 공개
--  2) 평가는 블라인드: reviews 표는 작성자 본인만 읽고, 다른 사람은 집계 함수로만 봄 (3건 미만이면 숨김)
--  3) 지원자 기록 공개 범위는 사장님 요금제(basic/plus)에 따라 서버 함수가 잘라서 줌
--  4) 급여 지급 방식(direct/escrow)은 settlements.method 로 분리, 나중에 교체

create type role_t as enum ('senior', 'owner', 'admin');
create type plan_t as enum ('basic', 'plus');
create type job_status_t as enum ('open', 'filled', 'closed');
create type app_status_t as enum ('applied', 'confirmed', 'checked_in', 'checked_out', 'completed', 'cancelled', 'no_show');
create type rating_t as enum ('good', 'ok', 'bad');
create type payout_method_t as enum ('direct', 'escrow');
create type settlement_state_t as enum ('waiting_owner_transfer', 'owner_marked_paid', 'held', 'paid_out');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role role_t not null,
  name text not null,           -- 화면에는 가운데를 가린 이름을 씀
  phone text not null,
  created_at timestamptz not null default now()
);

create table seniors (
  id uuid primary key references profiles on delete cascade,
  age_band text not null,
  district text not null,
  experience text not null default '',
  wanted_tasks text[] not null default '{}',
  disclosure_agreed_at timestamptz not null  -- 사장님께 보이는 기록에 동의한 시각
);

create table stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete cascade,
  name text not null,
  category text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  biz_no text not null,          -- 사업자등록번호
  plan plan_t not null default 'basic',
  checkin_secret text not null default replace(gen_random_uuid()::text, '-', '') -- QR 출근 서명용
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  task text not null,
  date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  headcount int not null check (headcount between 1 and 10),
  hourly_wage int not null check (hourly_wage >= 10700), -- 2027 최저임금
  note text not null default '',
  status job_status_t not null default 'open',
  created_at timestamptz not null default now()
);

create table applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs on delete cascade,
  senior_id uuid not null references seniors on delete cascade,
  status app_status_t not null default 'applied',
  check_in_at timestamptz,
  check_out_at timestamptz,
  check_in_method text check (check_in_method in ('location', 'qr')),
  created_at timestamptz not null default now(),
  unique (job_id, senior_id)
);

create table reviews (
  application_id uuid not null references applications on delete cascade,
  from_role role_t not null check (from_role in ('senior', 'owner')),
  author_id uuid not null references profiles,
  rating rating_t not null,
  created_at timestamptz not null default now(),
  primary key (application_id, from_role)
);

create table settlements (
  application_id uuid primary key references applications on delete cascade,
  method payout_method_t not null,
  wage int not null,
  fee int not null,
  state settlement_state_t not null,
  pg_ref text,                    -- escrow 방식일 때 PG사 거래번호
  updated_at timestamptz not null default now()
);

create table hire_proposals (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  senior_id uuid not null references seniors on delete cascade,
  monthly_wage int not null,
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

-- ───────── 권한 (RLS) ─────────
alter table profiles enable row level security;
alter table seniors enable row level security;
alter table stores enable row level security;
alter table jobs enable row level security;
alter table applications enable row level security;
alter table reviews enable row level security;
alter table settlements enable row level security;
alter table hire_proposals enable row level security;

-- 프로필·연락처: 본인만 직접 읽음. 상대 연락처는 아래 함수로만 (확정 후)
create policy own_profile on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy own_senior on seniors for all using (id = auth.uid()) with check (id = auth.uid());

-- 가게·공고: 누구나 읽기(로그인 사용자), 쓰기는 가게 주인만. plan 은 결제 서버만 바꾸도록 별도 처리
create policy stores_read on stores for select using (auth.role() = 'authenticated');
create policy stores_write on stores for insert with check (owner_id = auth.uid());
create policy stores_update on stores for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy jobs_read on jobs for select using (auth.role() = 'authenticated');
create policy jobs_write on jobs for all
  using (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));

-- 신청: 어르신 본인 것, 또는 그 공고의 가게 주인
create policy apps_senior on applications for select using (senior_id = auth.uid());
create policy apps_owner on applications for select using (
  exists (select 1 from jobs j join stores s on s.id = j.store_id where j.id = job_id and s.owner_id = auth.uid()));
create policy apps_apply on applications for insert with check (senior_id = auth.uid() and status = 'applied');
-- 상태 변경(확정·출근·퇴근·완료)은 아래 security definer 함수로만

-- 평가: 작성자 본인만 읽고 씀. 평가받은 사람도 개별 평가를 못 봄
create policy reviews_own on reviews for all using (author_id = auth.uid()) with check (author_id = auth.uid());

create policy settle_read on settlements for select using (
  exists (select 1 from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
          where a.id = application_id and (a.senior_id = auth.uid() or s.owner_id = auth.uid())));

create policy hires_owner on hire_proposals for all
  using (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));
create policy hires_senior on hire_proposals for select using (senior_id = auth.uid());

-- ───────── 집계·공개 함수 ─────────
-- 평가 비율: 3건 미만이면 null
create function good_percent(goods bigint, total bigint) returns int language sql immutable as $$
  select case when total >= 3 then round(goods * 100.0 / total)::int end $$;

-- 사장님이 지원자 목록을 볼 때: 요금제에 따라 기록을 잘라서, 연락처는 확정 이후만
create function applicants_for_job(p_job uuid)
returns table (
  application_id uuid, status app_status_t, senior_id uuid, name text, age_band text, experience text,
  phone text, worked int, good_pct int,
  attendance_pct int, no_show int, late int   -- plus 전용, basic 이면 null
) language sql security definer set search_path = public as $$
  with me as (
    select s.plan from jobs j join stores s on s.id = j.store_id
    where j.id = p_job and s.owner_id = auth.uid()
  ),
  hist as (
    select a.senior_id,
      count(*) filter (where a.status in ('checked_in','checked_out','completed'))::int as worked,
      count(*) filter (where a.status = 'no_show')::int as no_show,
      count(*) filter (where a.check_in_at > (j.date + j.start_time) + interval '10 minutes')::int as late
    from applications a join jobs j on j.id = a.job_id group by a.senior_id
  ),
  rate as (
    select a.senior_id, count(*) filter (where r.rating = 'good') as goods, count(*) as total
    from reviews r join applications a on a.id = r.application_id
    where r.from_role = 'owner' group by a.senior_id
  )
  select a.id, a.status, a.senior_id,
    left(p.name, 1) || '○' || right(p.name, 1), sn.age_band, sn.experience,
    case when a.status in ('confirmed','checked_in','checked_out','completed') then p.phone end,
    coalesce(h.worked, 0), good_percent(coalesce(rt.goods,0), coalesce(rt.total,0)),
    case when me.plan = 'plus' and coalesce(h.worked,0) + coalesce(h.no_show,0) > 0
         then round(h.worked * 100.0 / (h.worked + h.no_show))::int end,
    case when me.plan = 'plus' then coalesce(h.no_show, 0) end,
    case when me.plan = 'plus' then coalesce(h.late, 0) end
  from applications a
  join me on true
  join profiles p on p.id = a.senior_id
  join seniors sn on sn.id = a.senior_id
  left join hist h on h.senior_id = a.senior_id
  left join rate rt on rt.senior_id = a.senior_id
  where a.job_id = p_job and a.status <> 'cancelled';
$$;

-- 어르신이 가게를 볼 때: 어르신들이 남긴 평가의 집계만
create function store_rating(p_store uuid) returns table (total int, goods int, good_pct int)
language sql security definer set search_path = public as $$
  select count(*)::int, count(*) filter (where r.rating = 'good')::int,
         good_percent(count(*) filter (where r.rating = 'good'), count(*))
  from reviews r join applications a on a.id = r.application_id join jobs j on j.id = a.job_id
  where j.store_id = p_store and r.from_role = 'senior';
$$;

-- 확정: 가게 주인만, 인원 초과 금지
create function confirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_taken int;
begin
  select j.* into v_job from jobs j join applications a on a.job_id = j.id join stores s on s.id = j.store_id
   where a.id = p_app and s.owner_id = auth.uid() for update;
  if not found then raise exception 'not allowed'; end if;
  select count(*) into v_taken from applications
   where job_id = v_job.id and status in ('confirmed','checked_in','checked_out','completed');
  if v_taken >= v_job.headcount then raise exception '이미 필요한 인원을 모두 확정했어요'; end if;
  update applications set status = 'confirmed' where id = p_app and status = 'applied';
  if v_taken + 1 >= v_job.headcount then update jobs set status = 'filled' where id = v_job.id; end if;
end $$;

-- 출근: 본인, 확정된 일만. 위치(200m) 또는 가게 QR 비밀값
create function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_store.lat) / 2), 2) +
      cos(radians(v_store.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_store.lng) / 2), 2)));
    if v_dist > 200 then raise exception '가게와 너무 멀어요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;

-- ===== 0002_admin_dropoff.sql =====
-- 운영자용: 직거래 의심 신호 (src/domain/dropoff.ts 와 같은 규칙)
-- 최근 60일에 3번 이상 함께 일한 사장님-어르신 짝이 21일 넘게 끊겼으면 표시.
create function admin_dropoff_signals()
returns table (store_id uuid, senior_id uuid, shifts int, last_date date, quiet_days int, store_still_posting boolean)
language sql security definer set search_path = public as $$
  with me as (select 1 from profiles where id = auth.uid() and role = 'admin'),
  pairs as (
    select j.store_id, a.senior_id,
           count(*) filter (where j.date >= current_date - 60)::int as shifts,
           max(j.date) as last_date
    from applications a join jobs j on j.id = a.job_id
    where a.status = 'completed'
    group by j.store_id, a.senior_id
  )
  select p.store_id, p.senior_id, p.shifts, p.last_date, (current_date - p.last_date)::int,
         exists (select 1 from jobs j2 where j2.store_id = p.store_id and j2.date > p.last_date)
  from pairs p join me on true
  where p.shifts >= 3 and current_date - p.last_date >= 21
  order by 6 desc, 3 desc;
$$;

-- ===== 0003_documents.sql =====
-- 서류 대행: 일일 근로계약서 동의, 월별 일용근로소득 지급명세 자료
alter table applications add column contract_agreed_at timestamptz;

-- 어르신 본인이 확정된 일의 계약서에 동의
create function agree_contract(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update applications set contract_agreed_at = now()
   where id = p_app and senior_id = auth.uid() and status = 'confirmed';
  if not found then raise exception '확정된 일만 계약할 수 있어요'; end if;
end $$;

-- 출근은 계약서 동의 후에만
create or replace function require_contract_before_checkin() returns trigger
language plpgsql as $$
begin
  if new.status = 'checked_in' and old.status = 'confirmed' and new.contract_agreed_at is null then
    raise exception '근로계약서에 먼저 동의해 주세요';
  end if;
  return new;
end $$;
create trigger trg_contract_before_checkin before update on applications
  for each row execute function require_contract_before_checkin();

-- 일당 원천세: (일급 - 15만) × 6% × 45%, 1,000원 미만 소액부징수, 지방세 10%
create function daily_income_tax(p_wage int) returns int language sql immutable as $$
  select case when t < 1000 then 0 else t end
  from (select floor(greatest(p_wage - 150000, 0) * 270 / 10000.0)::int as t) x $$;

-- 사장님: 월별 지급명세 자료 (본인 가게만)
create function wage_statement(p_store uuid, p_month date)
returns table (senior_id uuid, senior_name text, work_days int, total_wage int, income_tax int, local_tax int)
language sql security definer set search_path = public as $$
  with d as (
    select a.senior_id, p.name,
           floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)::int as wage
    from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
    join profiles p on p.id = a.senior_id
    where s.id = p_store and s.owner_id = auth.uid() and a.status = 'completed'
      and date_trunc('month', j.date) = date_trunc('month', p_month)
  )
  select senior_id, name, count(*)::int, sum(wage)::int,
         sum(daily_income_tax(wage))::int, sum(floor(daily_income_tax(wage) * 0.1))::int
  from d group by senior_id, name;
$$;

-- ===== 0004_app_rpc.sql =====
-- 앱이 쓰는 나머지 함수들. 상태 변경은 모두 여기서만 (권한 확인 포함).

create function owns_app(p_app uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
                 where a.id = p_app and s.owner_id = auth.uid()) $$;

create function unconfirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  update applications set status = 'applied', contract_agreed_at = null where id = p_app and status = 'confirmed';
  update jobs set status = 'open' where id = (select job_id from applications where id = p_app);
end $$;

create function undo_check_in(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set status = 'confirmed', check_in_at = null, check_in_method = null
  where id = p_app and senior_id = auth.uid() and status = 'checked_in' $$;

create function check_out(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set status = 'checked_out', check_out_at = now()
  where id = p_app and senior_id = auth.uid() and status = 'checked_in' $$;

-- 사장님 근무 확인 + 정산 기록 (지급 방식은 앱 설정값을 받음)
create function complete_application(p_app uuid, p_method payout_method_t default 'direct') returns void
language plpgsql security definer set search_path = public as $$
declare v_wage int; v_fee int;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)::int into v_wage
    from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  v_fee := least(floor(v_wage * 0.1 / 10) * 10, 5000);
  update applications set status = 'completed' where id = p_app and status in ('checked_in', 'checked_out');
  insert into settlements (application_id, method, wage, fee, state)
  values (p_app, p_method, v_wage, v_fee, case when p_method = 'direct' then 'waiting_owner_transfer'::settlement_state_t else 'held'::settlement_state_t end)
  on conflict (application_id) do nothing;
end $$;

create function mark_no_show(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  update applications set status = 'no_show' where id = p_app and status = 'confirmed';
end $$;

-- 어르신: 내 일정 + 확정된 일만 가게 전화번호
create function my_shifts() returns table (
  application_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  contract_agreed_at timestamptz, job_id uuid, owner_phone text)
language sql security definer set search_path = public as $$
  select a.id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.contract_agreed_at, a.job_id,
         case when a.status in ('confirmed','checked_in','checked_out','completed') then p.phone end
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id join profiles p on p.id = s.owner_id
  where a.senior_id = auth.uid() and a.status <> 'cancelled' and j.date >= current_date - 1
  order by j.date, j.start_time $$;

-- 사장님: 오늘 확정된 근무 (연락처 포함, 확정 이후라 공개)
create function store_shifts(p_store uuid, p_date date) returns table (
  application_id uuid, job_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  senior_id uuid, name text, age_band text, phone text)
language sql security definer set search_path = public as $$
  select a.id, a.job_id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.senior_id,
         left(p.name, 1) || '○' || right(p.name, 1), sn.age_band, p.phone
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
  join profiles p on p.id = a.senior_id join seniors sn on sn.id = a.senior_id
  where s.id = p_store and s.owner_id = auth.uid() and j.date = p_date
    and a.status in ('confirmed','checked_in','checked_out','completed','no_show') $$;

-- 어르신 본인 기록 (집계만)
create function my_record() returns table (worked int, no_show int, late int, attendance_pct int, rating_total int, good_pct int)
language sql security definer set search_path = public as $$
  with h as (
    select count(*) filter (where a.status in ('checked_in','checked_out','completed'))::int as worked,
           count(*) filter (where a.status = 'no_show')::int as no_show,
           count(*) filter (where a.check_in_at > (j.date + j.start_time) + interval '10 minutes')::int as late
    from applications a join jobs j on j.id = a.job_id where a.senior_id = auth.uid()),
  r as (
    select count(*)::int as total, count(*) filter (where rv.rating = 'good') as goods
    from reviews rv join applications a on a.id = rv.application_id
    where a.senior_id = auth.uid() and rv.from_role = 'owner')
  select h.worked, h.no_show, h.late,
         case when h.worked + h.no_show > 0 then round(h.worked * 100.0 / (h.worked + h.no_show))::int end,
         r.total, good_percent(r.goods, r.total)
  from h, r $$;

create function my_earnings(p_month date) returns table (cnt int, total int)
language sql security definer set search_path = public as $$
  select count(*)::int, coalesce(sum(floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)), 0)::int
  from applications a join jobs j on j.id = a.job_id
  where a.senior_id = auth.uid() and a.status = 'completed' and date_trunc('month', j.date) = date_trunc('month', p_month) $$;
-- 새 Supabase 프로젝트는 SQL로 만든 표에 API 권한(GRANT)을 자동으로 주지 않을 수 있어요.
-- 그러면 "permission denied for table ..." 오류가 나요.
-- 표 접근 자체는 열어 주되, 누가 어떤 행을 보고 바꾸는지는 RLS 정책이 그대로 막아요.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- 로그인 전 화면에서 쓸 수 있는 건 읽기만 (RLS가 공개된 행만 보여줘요)
grant select on all tables in schema public to anon;

-- 앞으로 만드는 표·함수에도 같은 권한
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
alter default privileges in schema public grant select on tables to anon;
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
-- 로그인 안 한 손님도 홈(일자리 목록·상세)을 볼 수 있게.
-- 가게의 사업자번호와 QR 서명값은 누구에게도 표로 보여주지 않아요 (열 단위 권한).
revoke select on stores from anon, authenticated;
grant select (id, owner_id, name, category, address, lat, lng, plan) on stores to anon, authenticated;

drop policy if exists stores_read on stores;
create policy stores_read on stores for select using (true);
drop policy if exists jobs_read on jobs;
create policy jobs_read on jobs for select using (true);

grant execute on function store_rating(uuid) to anon;
-- 확정 방식 (사용자 결정 2026-12-12)
-- 기본: 사장님이 지원자를 골라 확정. 켜면: 선착순 바로 확정 / 단골(이 가게 2번 이상 완료) 바로 확정.
alter table stores add column if not exists auto_confirm_first boolean not null default false;
alter table stores add column if not exists auto_confirm_regulars boolean not null default false;
grant select (auto_confirm_first, auto_confirm_regulars) on stores to anon, authenticated;

-- 지원할 때 남기는 한마디 (사장님만 봐요)
alter table applications add column if not exists message text check (char_length(message) <= 200);

create or replace function set_confirm_settings(p_store uuid, p_first boolean, p_regulars boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update stores set auto_confirm_first = p_first, auto_confirm_regulars = p_regulars
   where id = p_store and owner_id = auth.uid();
  if not found then raise exception 'not allowed'; end if;
end $$;

create or replace function auto_confirm_on_apply() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_store stores; v_taken int; v_done int;
begin
  select * into v_job from jobs where id = new.job_id for update;
  select * into v_store from stores where id = v_job.store_id;
  if not (v_store.auto_confirm_first or v_store.auto_confirm_regulars) then return new; end if;
  select count(*) into v_taken from applications
   where job_id = v_job.id and status in ('confirmed','checked_in','checked_out','completed');
  if v_taken >= v_job.headcount then return new; end if;
  if not v_store.auto_confirm_first then
    select count(*) into v_done from applications a join jobs j on j.id = a.job_id
     where a.senior_id = new.senior_id and j.store_id = v_store.id and a.status = 'completed';
    if v_done < 2 then return new; end if;
  end if;
  update applications set status = 'confirmed' where id = new.id;
  if v_taken + 1 >= v_job.headcount then update jobs set status = 'filled' where id = v_job.id; end if;
  return new;
end $$;

drop trigger if exists trg_auto_confirm on applications;
create trigger trg_auto_confirm after insert on applications for each row execute function auto_confirm_on_apply();

-- 사장님: 지원자가 남긴 한마디
create or replace function application_messages(p_job uuid) returns table (application_id uuid, message text)
language sql stable security definer set search_path = public as $$
  select a.id, a.message from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.job_id = p_job and s.owner_id = auth.uid() and a.message is not null;
$$;

grant execute on function set_confirm_settings(uuid, boolean, boolean), application_messages(uuid) to authenticated;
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
-- 공고 수정 (사용자 요청 2026-12-12)
-- 지원자가 있으면: 시급은 올리기만, 확정 인원보다 적게 못 줄임, 출근이 시작됐거나 지난 공고는 못 고침.
-- 날짜·시간·시급·업무가 바뀌면 지원자에게 표시하고 다시 동의를 받아요 (확정자는 계약서 다시 동의).
alter table applications add column if not exists job_changed_at timestamptz;

create or replace function guard_job_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_active int; v_confirmed int; v_started int;
begin
  new.store_id := old.store_id;
  new.five_plus := old.five_plus;
  select count(*) filter (where status in ('applied','confirmed')),
         count(*) filter (where status in ('confirmed','checked_in','checked_out','completed')),
         count(*) filter (where status in ('checked_in','checked_out','completed','no_show'))
    into v_active, v_confirmed, v_started
    from applications where job_id = old.id;
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.headcount, new.note, new.todos)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.headcount, old.note, old.todos) then
    if v_started > 0 then raise exception '이미 출근한 분이 있어서 고칠 수 없어요'; end if;
    if old.date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 공고는 고칠 수 없어요'; end if;
    if v_active > 0 and new.hourly_wage < old.hourly_wage then raise exception '지원자가 있으면 시급은 올리기만 할 수 있어요'; end if;
    if new.headcount < v_confirmed then raise exception '이미 확정한 인원보다 적게 줄일 수 없어요'; end if;
  end if;
  if new.status <> 'closed' then
    new.status := case when v_confirmed >= new.headcount then 'filled'::job_status_t else 'open'::job_status_t end;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_job_update on jobs;
create trigger trg_guard_job_update before update on jobs for each row execute function guard_job_update();

create or replace function notify_job_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task) then
    update applications set job_changed_at = now(),
           contract_agreed_at = case when status = 'confirmed' then null else contract_agreed_at end
     where job_id = new.id and status in ('applied', 'confirmed');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_job_change on jobs;
create trigger trg_notify_job_change after update on jobs for each row execute function notify_job_change();

-- 일하는 분: 바뀐 조건 확인 / 이번엔 못 해요 (조건이 바뀐 확정 건은 불이익 없이 취소)
create or replace function ack_job_change(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set job_changed_at = null where id = p_app and senior_id = auth.uid() $$;

create or replace function cancel_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_job uuid;
begin
  update applications set status = 'cancelled'
   where id = p_app and senior_id = auth.uid()
     and (status = 'applied' or (status = 'confirmed' and job_changed_at is not null))
  returning job_id into v_job;
  if v_job is null then raise exception '확정된 일은 사장님께 먼저 연락해 주세요'; end if;
  update jobs set status = 'open' where id = v_job and status = 'filled';
end $$;

grant execute on function ack_job_change(uuid), cancel_application(uuid) to authenticated;
-- 정기 예약 + 시장 일손 풀 (사용자 결정 2026-12-12)

-- 1) 시장·상가 묶음
create table if not exists markets (id text primary key, name text not null, city text not null);
insert into markets (id, name, city) values
  ('dg-seomun', '서문시장', '대구'),
  ('dg-chilseong', '칠성시장', '대구'),
  ('dg-gyodong', '교동시장', '대구'),
  ('dg-bongdeok', '봉덕시장', '대구'),
  ('dg-gwanmun', '관문시장', '대구'),
  ('dg-sinmae', '신매시장', '대구'),
  ('se-mangwon', '망원시장', '서울'),
  ('se-namdaemun', '남대문시장', '서울'),
  ('se-gwangjang', '광장시장', '서울'),
  ('se-gyeongdong', '경동시장', '서울'),
  ('se-tongin', '통인시장', '서울'),
  ('se-garak', '가락시장', '서울')
on conflict (id) do update set name = excluded.name, city = excluded.city;
alter table markets enable row level security;
drop policy if exists markets_read on markets;
create policy markets_read on markets for select using (true);
grant select on markets to anon, authenticated;

alter table stores add column if not exists market_id text references markets;
grant select (market_id) on stores to anon, authenticated;

-- 2) 매주 반복 공고 + 단골 먼저 보여 주기
create table if not exists job_series (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  task text not null,
  weekdays int[] not null check (array_length(weekdays, 1) between 1 and 7), -- 1=월 … 7=일
  start_time time not null,
  end_time time not null check (end_time > start_time),
  headcount int not null check (headcount between 1 and 10),
  hourly_wage int not null check (hourly_wage >= 10700),
  note text not null default '',
  todos text[] not null default '{}',
  priority_hours int not null default 0 check (priority_hours between 0 and 24),
  until date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table job_series enable row level security;
drop policy if exists series_owner on job_series;
create policy series_owner on job_series for all
  using (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));
grant select, insert, update, delete on job_series to authenticated;

alter table jobs add column if not exists series_id uuid references job_series on delete set null;
alter table jobs add column if not exists priority_until timestamptz;

-- 반복 공고를 앞으로 4주치까지 채워요 (누가 불러도 같은 결과, 화면 열 때 불러요)
create or replace function ensure_series_jobs() returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into jobs (store_id, series_id, task, date, start_time, end_time, headcount, hourly_wage, note, todos, priority_until)
  select s.id_store, s.id, s.task, d::date, s.start_time, s.end_time, s.headcount, s.hourly_wage, s.note, s.todos,
         case when s.priority_hours > 0 then now() + make_interval(hours => s.priority_hours) end
  from (select js.*, js.store_id as id_store from job_series js where js.active) s
  cross join lateral generate_series((now() at time zone 'Asia/Seoul')::date,
                                     least(s.until, (now() at time zone 'Asia/Seoul')::date + 27), interval '1 day') d
  where extract(isodow from d)::int = any(s.weekdays)
    and not exists (select 1 from jobs j where j.series_id = s.id and j.date = d::date);
  get diagnostics v = row_count;
  return v;
end $$;

-- 3) 지원자: 이 시장에서 일해 본 횟수 (어느 가게인지는 안 보여요)
create or replace function applicant_market_stats(p_job uuid) returns table (application_id uuid, market_shifts int, store_shifts int)
language sql stable security definer set search_path = public as $$
  select a.id,
    (select count(*)::int from applications a2 join jobs j2 on j2.id = a2.job_id join stores s2 on s2.id = j2.store_id
      where a2.senior_id = a.senior_id and a2.status = 'completed' and s.market_id is not null and s2.market_id = s.market_id),
    (select count(*)::int from applications a3 join jobs j3 on j3.id = a3.job_id
      where a3.senior_id = a.senior_id and a3.status = 'completed' and j3.store_id = s.id)
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
  where a.job_id = p_job and s.owner_id = auth.uid() $$;

-- 4) 일하는 분: 내가 일해 본 가게 (단골 먼저 공개 공고를 볼 수 있어요)
create or replace function my_worked_stores() returns table (store_id uuid, market_id text)
language sql stable security definer set search_path = public as $$
  select distinct j.store_id, s.market_id from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
  where a.senior_id = auth.uid() and a.status = 'completed' $$;

grant execute on function ensure_series_jobs() to anon, authenticated;
grant execute on function applicant_market_stats(uuid), my_worked_stores() to authenticated;
-- 공고마다 일하는 곳 (사용자 요청 2026-12-13): 인테리어처럼 현장이 매번 바뀌는 업종.
-- 비워 두면 가게 주소. 좌표가 없으면 위치 출근 대신 사장님 휴대폰에 띄운 QR로 출근해요.
alter table jobs add column if not exists work_address text;
alter table jobs add column if not exists work_lat double precision;
alter table jobs add column if not exists work_lng double precision;
alter table job_series add column if not exists work_address text;
alter table job_series add column if not exists work_lat double precision;
alter table job_series add column if not exists work_lng double precision;

-- 출근: 위치는 공고 근무지(없으면 가게) 기준 200m
create or replace function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_job jobs; v_lat double precision; v_lng double precision; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  select j.* into v_job from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    if v_job.work_address is not null then
      v_lat := v_job.work_lat; v_lng := v_job.work_lng;
      if v_lat is null then raise exception '이 현장은 위치 출근이 안 돼요. 사장님 휴대폰의 출근 QR을 찍어 주세요'; end if;
    else
      v_lat := v_store.lat; v_lng := v_store.lng;
    end if;
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_lat) / 2), 2) +
      cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2)));
    if v_dist > 200 then raise exception '일하는 곳과 너무 멀어요 (200m 안에서 눌러 주세요)'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;

-- 근무지가 바뀌면 지원자에게 다시 확인 (0010 규칙에 근무지 추가)
create or replace function notify_job_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.work_address)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.work_address) then
    update applications set job_changed_at = now(),
           contract_agreed_at = case when status = 'confirmed' then null else contract_agreed_at end
     where job_id = new.id and status in ('applied', 'confirmed');
  end if;
  return new;
end $$;

create or replace function ensure_series_jobs() returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into jobs (store_id, series_id, task, date, start_time, end_time, headcount, hourly_wage, note, todos, priority_until, work_address, work_lat, work_lng)
  select s.store_id, s.id, s.task, d::date, s.start_time, s.end_time, s.headcount, s.hourly_wage, s.note, s.todos,
         case when s.priority_hours > 0 then now() + make_interval(hours => s.priority_hours) end,
         s.work_address, s.work_lat, s.work_lng
  from job_series s
  cross join lateral generate_series((now() at time zone 'Asia/Seoul')::date,
                                     least(s.until, (now() at time zone 'Asia/Seoul')::date + 27), interval '1 day') d
  where s.active and extract(isodow from d)::int = any(s.weekdays)
    and not exists (select 1 from jobs j where j.series_id = s.id and j.date = d::date);
  get diagnostics v = row_count;
  return v;
end $$;

-- 출근이 시작된 공고는 근무지도 못 바꿔요
create or replace function guard_job_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_active int; v_confirmed int; v_started int;
begin
  new.store_id := old.store_id;
  new.five_plus := old.five_plus;
  select count(*) filter (where status in ('applied','confirmed')),
         count(*) filter (where status in ('confirmed','checked_in','checked_out','completed')),
         count(*) filter (where status in ('checked_in','checked_out','completed','no_show'))
    into v_active, v_confirmed, v_started
    from applications where job_id = old.id;
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.headcount, new.note, new.todos, new.work_address, new.work_lat)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.headcount, old.note, old.todos, old.work_address, old.work_lat) then
    if v_started > 0 then raise exception '이미 출근한 분이 있어서 고칠 수 없어요'; end if;
    if old.date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 공고는 고칠 수 없어요'; end if;
    if v_active > 0 and new.hourly_wage < old.hourly_wage then raise exception '지원자가 있으면 시급은 올리기만 할 수 있어요'; end if;
    if new.headcount < v_confirmed then raise exception '이미 확정한 인원보다 적게 줄일 수 없어요'; end if;
  end if;
  if new.status <> 'closed' then
    new.status := case when v_confirmed >= new.headcount then 'filled'::job_status_t else 'open'::job_status_t end;
  end if;
  return new;
end $$;

-- 0013_checkin_radius
-- 출근 버튼 확인 거리 200m → 1km (실내·큰 현장 GPS 오차 감안). QR 출근은 그대로
create or replace function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_job jobs; v_lat double precision; v_lng double precision; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  select j.* into v_job from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    if v_job.work_address is not null then
      v_lat := v_job.work_lat; v_lng := v_job.work_lng;
      if v_lat is null then raise exception '이 현장은 위치 출근이 안 돼요. 사장님 휴대폰의 출근 QR을 찍어 주세요'; end if;
    else
      v_lat := v_store.lat; v_lng := v_store.lng;
    end if;
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_lat) / 2), 2) +
      cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2)));
    if v_dist > 1000 then raise exception '일하는 곳과 너무 멀어요 (1km 안에서 눌러 주세요)'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;

-- 0014_checkin_radius_200
-- 출근 버튼 확인 거리 1km → 200m 되돌림 (사용자 결정 2026-12-13)
create or replace function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_job jobs; v_lat double precision; v_lng double precision; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  select j.* into v_job from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    if v_job.work_address is not null then
      v_lat := v_job.work_lat; v_lng := v_job.work_lng;
      if v_lat is null then raise exception '이 현장은 위치 출근이 안 돼요. 사장님 휴대폰의 출근 QR을 찍어 주세요'; end if;
    else
      v_lat := v_store.lat; v_lng := v_store.lng;
    end if;
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_lat) / 2), 2) +
      cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2)));
    if v_dist > 200 then raise exception '일하는 곳과 너무 멀어요 (200m 안에서 눌러 주세요)'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;
