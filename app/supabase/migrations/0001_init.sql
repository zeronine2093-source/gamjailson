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
