-- 보안 점검 수정 (사용자 결정 2026-12-13: "보안 구멍 전부 지금 고치기")
-- 1) 스스로 관리자 되기 막기  2) 평가는 그 근무의 당사자만, 근무 뒤에만  3) 요금제·QR 값은 사장님이 직접 못 바꿈
-- 4) 기록 삭제 막기  5) 출근은 근무 시간에만, QR 새로 만들기  6) 지원은 서버 함수로만 (마감·단골 먼저 규칙)
-- 7) 정식 채용 제안 수락은 일하는 분만  8) 확정 취소 기록·제한  9) 로그인 안 한 사람은 아무것도 못 읽음
-- 10) 지각 계산 시간대 오류 고침 (서버 시간이 UTC라 지각이 안 잡히던 문제)

-- ───────── 1) 역할: 앱에서는 일하는 분/사장님만. 관리자는 SQL 편집기에서만 ─────────
drop policy if exists own_profile on profiles;
drop policy if exists profile_read on profiles;
drop policy if exists profile_insert on profiles;
drop policy if exists profile_update on profiles;
create policy profile_read on profiles for select using (id = auth.uid());
create policy profile_insert on profiles for insert with check (id = auth.uid() and role in ('senior', 'owner'));
create policy profile_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- 지우기 정책이 없어서 앱에서는 프로필을 못 지워요 (탈퇴는 나중에 기록 보존 규칙과 함께 서버 함수로)

create or replace function guard_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- SQL 편집기·서버 작업
  if tg_op = 'INSERT' then
    if new.role = 'admin' then raise exception '관리자 계정은 앱에서 만들 수 없어요'; end if;
  elsif new.role is distinct from old.role and (old.role = 'admin' or new.role = 'admin') then
    raise exception '관리자 역할은 앱에서 바꿀 수 없어요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_role on profiles;
create trigger trg_guard_profile_role before insert or update on profiles for each row execute function guard_profile_role();

drop policy if exists own_senior on seniors;
drop policy if exists senior_read on seniors;
drop policy if exists senior_insert on seniors;
drop policy if exists senior_update on seniors;
create policy senior_read on seniors for select using (id = auth.uid());
create policy senior_insert on seniors for insert with check (id = auth.uid());
create policy senior_update on seniors for update using (id = auth.uid()) with check (id = auth.uid());

-- ───────── 2) 평가: submit_review 함수로만 ─────────
drop policy if exists reviews_own on reviews;
drop policy if exists reviews_read_own on reviews;
create policy reviews_read_own on reviews for select using (author_id = auth.uid());
revoke insert, update, delete on reviews from anon, authenticated;

-- 지금까지 당사자가 아닌 사람이 남긴 평가는 지워요
delete from reviews r
 using applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
 where a.id = r.application_id
   and not ((r.from_role = 'senior' and r.author_id = a.senior_id) or (r.from_role = 'owner' and r.author_id = s.owner_id));

create or replace function submit_review(p_app uuid, p_rating rating_t) returns void
language plpgsql security definer set search_path = public as $$
declare v_role role_t; v_status app_status_t;
begin
  select case when a.senior_id = auth.uid() then 'senior'::role_t when s.owner_id = auth.uid() then 'owner'::role_t end, a.status
    into v_role, v_status
    from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app;
  if v_role is null then raise exception '이 근무를 평가할 수 없어요'; end if;
  if v_role = 'senior' and v_status not in ('checked_out', 'completed') then raise exception '퇴근한 뒤에 평가할 수 있어요'; end if;
  if v_role = 'owner' and v_status <> 'completed' then raise exception '근무 확인을 마친 뒤에 평가할 수 있어요'; end if;
  insert into reviews (application_id, from_role, author_id, rating) values (p_app, v_role, auth.uid(), p_rating)
  on conflict (application_id, from_role) do update set rating = excluded.rating, created_at = now()
   where reviews.author_id = auth.uid();
end $$;

-- ───────── 3) 가게: 요금제·QR 값·주인은 사장님이 직접 못 바꿈 ─────────
create or replace function guard_store_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if; -- 결제 서버·SQL 편집기·관리자
  if tg_op = 'INSERT' then
    new.plan := 'basic';
    new.checkin_secret := replace(gen_random_uuid()::text, '-', '');
  else
    new.plan := old.plan;
    new.owner_id := old.owner_id;
    if coalesce(current_setting('gamjailson.qr_rotate', true), '') <> 'on' then
      new.checkin_secret := old.checkin_secret;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_store_fields on stores;
create trigger trg_guard_store_fields before insert or update on stores for each row execute function guard_store_fields();

-- QR 새로 만들기: 예전 QR(사진으로 찍어 간 것 포함)은 바로 못 쓰게 돼요
create or replace function rotate_store_qr(p_store uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  perform set_config('gamjailson.qr_rotate', 'on', true);
  update stores set checkin_secret = replace(gen_random_uuid()::text, '-', '')
   where id = p_store and owner_id = auth.uid()
  returning checkin_secret into v;
  perform set_config('gamjailson.qr_rotate', 'off', true);
  if v is null then raise exception 'not allowed'; end if;
  return v;
end $$;

-- ───────── 4) 기록 보존: 공고·가게·신청은 지울 수 없어요 (마감만) ─────────
drop policy if exists jobs_write on jobs;
drop policy if exists jobs_insert on jobs;
drop policy if exists jobs_update on jobs;
create policy jobs_insert on jobs for insert
  with check (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));
create policy jobs_update on jobs for update
  using (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));
revoke delete on jobs, stores, applications, settlements, profiles, seniors, hire_proposals from anon, authenticated;

-- 새 공고: 상태는 모집 중으로 시작, 단골 먼저 공개는 최대 24시간
create or replace function guard_job_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  new.status := 'open';
  if new.priority_until is not null then new.priority_until := least(new.priority_until, now() + interval '24 hours'); end if;
  return new;
end $$;
drop trigger if exists trg_guard_job_insert on jobs;
create trigger trg_guard_job_insert before insert on jobs for each row execute function guard_job_insert();

-- ───────── 5) 출근: 시작 30분 전부터 끝나는 시각까지만 (위치·QR 모두) ─────────
create or replace function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_job jobs; v_lat double precision; v_lng double precision; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  select j.* into v_job from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  if now() < ((v_job.date + v_job.start_time) at time zone 'Asia/Seoul') - interval '30 minutes' then
    raise exception '출근은 시작 30분 전부터 할 수 있어요';
  end if;
  if now() > ((v_job.date + v_job.end_time) at time zone 'Asia/Seoul') then
    raise exception '근무 시간이 이미 끝났어요. 사장님께 말씀해 주세요';
  end if;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요. 가게에 붙은 새 QR을 찍어 주세요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    if p_lat is null or p_lng is null then raise exception '위치를 못 찾았어요. 위치 권한을 허용해 주세요'; end if;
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

-- ───────── 6) 지원: apply_job 함수로만 ─────────
drop policy if exists apps_apply on applications;
revoke insert, update on applications from anon, authenticated;

create or replace function apply_job(p_job uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_id uuid; v_status app_status_t;
begin
  if not exists (select 1 from seniors where id = auth.uid()) then raise exception '일하는 분으로 가입한 뒤 신청할 수 있어요'; end if;
  select * into v_job from jobs where id = p_job;
  if not found then raise exception '공고를 찾을 수 없어요'; end if;
  select id, status into v_id, v_status from applications where job_id = p_job and senior_id = auth.uid();
  if v_id is not null then
    if v_status = 'cancelled' then raise exception '취소한 공고는 다시 신청할 수 없어요'; end if;
    return v_id; -- 이미 신청함
  end if;
  if v_job.status <> 'open' then raise exception '이미 마감된 공고예요'; end if;
  if (v_job.date + v_job.start_time) <= (now() at time zone 'Asia/Seoul') then raise exception '이미 시작된 일이에요'; end if;
  if v_job.priority_until is not null and v_job.priority_until > now() and not exists (
       select 1 from applications a join jobs j on j.id = a.job_id
        where a.senior_id = auth.uid() and j.store_id = v_job.store_id and a.status = 'completed') then
    raise exception '지금은 이 가게에서 일해 본 분께 먼저 공개된 공고예요';
  end if;
  insert into applications (job_id, senior_id, message)
  values (p_job, auth.uid(), nullif(left(btrim(coalesce(p_message, '')), 200), ''))
  returning id into v_id;
  return v_id;
end $$;

-- ───────── 7) 정식 채용 제안: 함께 일해 본 분께만, 수락·거절은 일하는 분만 ─────────
drop policy if exists hires_owner on hire_proposals;
drop policy if exists hires_owner_read on hire_proposals;
drop policy if exists hires_owner_insert on hire_proposals;
create policy hires_owner_read on hire_proposals for select
  using (exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid()));
create policy hires_owner_insert on hire_proposals for insert
  with check (status = 'proposed'
    and exists (select 1 from stores s where s.id = store_id and s.owner_id = auth.uid())
    and exists (select 1 from applications a join jobs j on j.id = a.job_id
                 where j.store_id = hire_proposals.store_id and a.senior_id = hire_proposals.senior_id and a.status = 'completed'));
revoke update on hire_proposals from anon, authenticated;

create or replace function respond_hire_proposal(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update hire_proposals set status = case when p_accept then 'accepted' else 'declined' end
   where id = p_id and senior_id = auth.uid() and status = 'proposed';
  if not found then raise exception '받은 제안을 찾을 수 없어요'; end if;
end $$;

-- ───────── 8) 확정 취소: 기록하고, 7일에 10번 넘으면 막아요 (전화번호만 받아 가는 것 방지) ─────────
create table if not exists unconfirm_log (
  id bigserial primary key,
  store_id uuid not null references stores on delete cascade,
  application_id uuid not null,
  at timestamptz not null default now()
);
alter table unconfirm_log enable row level security; -- 정책 없음: 함수로만 씀
revoke all on unconfirm_log from anon, authenticated;

create or replace function unconfirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select j.store_id into v_store from applications a join jobs j on j.id = a.job_id where a.id = p_app and a.status = 'confirmed';
  if v_store is null then return; end if;
  if (select count(*) from unconfirm_log where store_id = v_store and at > now() - interval '7 days') >= 10 then
    raise exception '확정 취소가 너무 많아요. 일주일 뒤에 다시 하거나 운영자에게 문의해 주세요';
  end if;
  insert into unconfirm_log (store_id, application_id) values (v_store, p_app);
  update applications set status = 'applied', contract_agreed_at = null where id = p_app and status = 'confirmed';
  update jobs set status = 'open' where id = (select job_id from applications where id = p_app) and status = 'filled';
end $$;

-- 운영자: 최근 30일 확정 취소가 3번 이상인 가게
create or replace function admin_unconfirm_signals() returns table (store_id uuid, store_name text, cnt int, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.store_id, s.name, count(*)::int, max(l.at)
  from unconfirm_log l join stores s on s.id = l.store_id
  where is_admin() and l.at > now() - interval '30 days'
  group by l.store_id, s.name having count(*) >= 3
  order by 3 desc $$;

-- ───────── 9) 로그인 안 한 사람(anon)은 아무것도 못 읽고 못 불러요 ─────────
revoke select on all tables in schema public from anon;
alter default privileges in schema public revoke select on tables from anon;
drop policy if exists stores_read on stores;
create policy stores_read on stores for select to authenticated using (true);
drop policy if exists jobs_read on jobs;
create policy jobs_read on jobs for select to authenticated using (true);

-- 함수는 기본으로 누구나(PUBLIC) 부를 수 있어서, 로그인한 사람에게만 다시 줘요
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- ───────── 10) 지각 계산: 근무 시각은 한국 시간 기준 ─────────
create or replace function applicants_for_job(p_job uuid)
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
      count(*) filter (where a.check_in_at > ((j.date + j.start_time) at time zone 'Asia/Seoul') + interval '10 minutes')::int as late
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

create or replace function my_record() returns table (worked int, no_show int, late int, attendance_pct int, rating_total int, good_pct int)
language sql security definer set search_path = public as $$
  with h as (
    select count(*) filter (where a.status in ('checked_in','checked_out','completed'))::int as worked,
           count(*) filter (where a.status = 'no_show')::int as no_show,
           count(*) filter (where a.check_in_at > ((j.date + j.start_time) at time zone 'Asia/Seoul') + interval '10 minutes')::int as late
    from applications a join jobs j on j.id = a.job_id where a.senior_id = auth.uid()),
  r as (
    select count(*)::int as total, count(*) filter (where rv.rating = 'good') as goods
    from reviews rv join applications a on a.id = rv.application_id
    where a.senior_id = auth.uid() and rv.from_role = 'owner')
  select h.worked, h.no_show, h.late,
         case when h.worked + h.no_show > 0 then round(h.worked * 100.0 / (h.worked + h.no_show))::int end,
         r.total, good_percent(r.goods, r.total)
  from h, r $$;

