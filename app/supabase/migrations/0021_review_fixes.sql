-- 0021 점검에서 나온 빈틈 막기 (2026-12-22, database-reviewer 점검)
-- 1) 공고 날짜를 옮겨 가짜 노쇼를 만들거나 늦은 취소를 지우던 길 막기
-- 2) 이용 정지된 사장님이 공고를 다시 열고 확정하던 길 막기
-- 3) 이미 취소된 신청을 확정하면 공고만 '확정 완료'가 되던 문제
-- 4) 매주 반복 공고가 두 벌 생기던 문제, 남의 반복 공고를 막던 문제
-- 5) 동시에 신청할 때 한쪽이 오류 나던 문제(교착)
-- 6) 탈퇴한 계정의 남은 로그인으로 쓰기 막기
-- 7) 바뀐 게 없는데 성공으로 보이던 함수들  8) 색인  9) 새 함수 기본 권한

-- ───────── 공통 ─────────
create or replace function store_suspended(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from stores s join suspensions x on x.user_id = s.owner_id
                  where s.id = p_store and x.until > now()) $$;
revoke all on function store_suspended(uuid) from public, anon, authenticated;

-- 확정된 뒤 시간이 바뀌었는데 아직 일하는 분이 동의하지 않았을 때, 원래 시작 시각
alter table applications add column if not exists agreed_start_at timestamptz;

-- ───────── 1·2·3) 확정 ─────────
create or replace function confirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_taken int;
begin
  select j.* into v_job from jobs j join applications a on a.job_id = j.id join stores s on s.id = j.store_id
   where a.id = p_app and s.owner_id = auth.uid() for update of j, a;
  if not found then raise exception 'not allowed'; end if;
  if store_suspended(v_job.store_id) then raise exception '운영자가 이용을 잠시 멈췄어요. 고객센터로 문의해 주세요'; end if;
  if v_job.status = 'closed' then raise exception '마감된 공고예요'; end if;
  if job_starts_at(v_job.date, v_job.start_time) <= now() then raise exception '이미 시작 시간이 지난 공고예요'; end if;
  select count(*) into v_taken from applications
   where job_id = v_job.id and status in ('confirmed','checked_in','checked_out','completed');
  if v_taken >= v_job.headcount then raise exception '이미 필요한 인원을 모두 확정했어요'; end if;
  update applications set status = 'confirmed', agreed_start_at = null where id = p_app and status = 'applied';
  if not found then raise exception '취소됐거나 이미 확정된 신청이에요. 화면을 새로 고쳐 주세요'; end if;
  if v_taken + 1 >= v_job.headcount then update jobs set status = 'filled' where id = v_job.id; end if;
end $$;

-- 확정 취소: 시간을 옮긴 뒤 취소해도 원래 시작 시각 기준으로 기록해요
create or replace function unconfirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid; v_start timestamptz;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select j.store_id, least(job_starts_at(j.date, j.start_time), a.agreed_start_at) into v_store, v_start
    from applications a join jobs j on j.id = a.job_id where a.id = p_app and a.status = 'confirmed' for update of a;
  if v_store is null then return; end if;
  if (select count(*) from unconfirm_log where store_id = v_store and at > now() - interval '7 days') >= 10 then
    raise exception '확정 취소가 너무 많아요. 일주일 뒤에 다시 하거나 고객센터로 문의해 주세요';
  end if;
  insert into unconfirm_log (store_id, application_id, kind) values (v_store, p_app, cancel_kind_for(v_start));
  update applications set status = 'applied', contract_agreed_at = null, agreed_start_at = null where id = p_app and status = 'confirmed';
  update jobs set status = 'open' where id = (select job_id from applications where id = p_app) and status = 'filled';
end $$;

-- 노쇼: 바뀐 조건에 아직 동의하지 않은 분은 노쇼로 못 남겨요
create or replace function mark_no_show(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs; a applications;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select * into a from applications where id = p_app for update;
  if a.status = 'no_show' then return; end if;
  if a.status <> 'confirmed' then raise exception '이미 출근했거나 취소된 근무예요. 화면을 새로 고쳐 주세요'; end if;
  if a.job_changed_at is not null then raise exception '바뀐 조건에 아직 동의하지 않은 분이라 노쇼로 남길 수 없어요. 확정을 취소해 주세요'; end if;
  select * into j from jobs where id = a.job_id;
  if now() < job_starts_at(j.date, j.start_time) + interval '30 minutes' then
    raise exception '근무 시작 30분 뒤부터 누를 수 있어요. 먼저 전화해 보세요';
  end if;
  update applications set status = 'no_show' where id = p_app;
end $$;

-- 조건이 바뀌면 다시 확인 + 확정된 분의 원래 시작 시각 기억
create or replace function notify_job_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.work_address)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.work_address) then
    update applications set job_changed_at = now(),
           contract_agreed_at = case when status = 'confirmed' then null else contract_agreed_at end,
           agreed_start_at = case when status = 'confirmed' then coalesce(agreed_start_at, job_starts_at(old.date, old.start_time)) end
     where job_id = new.id and status in ('applied', 'confirmed');
  end if;
  return new;
end $$;

create or replace function ack_job_change(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set job_changed_at = null, agreed_start_at = null where id = p_app and senior_id = auth.uid() $$;

-- ───────── 공고 고치기·올리기 ─────────
create or replace function guard_job_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_active int; v_confirmed int; v_started int; v_changed boolean;
begin
  new.store_id := old.store_id;
  new.five_plus := old.five_plus;
  if new.series_id is not null then new.series_id := old.series_id; end if; -- 다른 반복 공고에 끼워 넣지 못해요
  select count(*) filter (where status in ('applied','confirmed')),
         count(*) filter (where status in ('confirmed','checked_in','checked_out','completed')),
         count(*) filter (where status in ('checked_in','checked_out','completed','no_show'))
    into v_active, v_confirmed, v_started
    from applications where job_id = old.id;
  v_changed := (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.headcount, new.note, new.todos, new.work_address, new.work_lat)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.headcount, old.note, old.todos, old.work_address, old.work_lat);
  if auth.uid() is not null and (v_changed or (old.status = 'closed' and new.status <> 'closed')) and store_suspended(old.store_id) then
    raise exception '운영자가 이용을 잠시 멈췄어요. 고객센터로 문의해 주세요';
  end if;
  if v_changed then
    if v_started > 0 then raise exception '이미 출근한 분이 있어서 고칠 수 없어요'; end if;
    if old.date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 공고는 고칠 수 없어요'; end if;
    if (new.date, new.start_time) is distinct from (old.date, old.start_time) and job_starts_at(new.date, new.start_time) <= now() then
      raise exception '이미 지난 날짜·시간으로는 바꿀 수 없어요';
    end if;
    if v_active > 0 and new.hourly_wage < old.hourly_wage then raise exception '지원자가 있으면 시급은 올리기만 할 수 있어요'; end if;
    if new.headcount < v_confirmed then raise exception '이미 확정한 인원보다 적게 줄일 수 없어요'; end if;
  end if;
  if new.status <> 'closed' then
    new.status := case when v_confirmed >= new.headcount then 'filled'::job_status_t else 'open'::job_status_t end;
  end if;
  return new;
end $$;

create or replace function guard_job_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if exists (select 1 from profiles where id = auth.uid() and withdrawn_at is not null) then raise exception '탈퇴한 계정이에요'; end if;
  if store_suspended(new.store_id) then
    if auth.uid() = (select owner_id from stores where id = new.store_id) then
      raise exception '운영자가 이용을 잠시 멈췄어요. 고객센터로 문의해 주세요';
    end if;
    return null; -- 매주 반복 공고 채우기 등에서는 조용히 건너뛰어요
  end if;
  if new.series_id is not null and not exists (select 1 from job_series where id = new.series_id and store_id = new.store_id) then
    raise exception '우리 가게의 반복 공고가 아니에요';
  end if;
  new.status := 'open';
  if new.priority_until is not null then new.priority_until := least(new.priority_until, now() + interval '24 hours'); end if;
  return new;
end $$;

-- ───────── 4) 반복 공고: 같은 날 하나만 ─────────
-- 남의 반복 공고 번호를 단 공고는 떼어 놓아요
update jobs j set series_id = null from job_series s where s.id = j.series_id and s.store_id <> j.store_id;
-- 두 벌 생긴 날은 지원자가 많은(같으면 먼저 만든) 공고만 반복 공고로 두고, 나머지는 떼어요. 지원자가 없으면 마감해요.
with ranked as (
  select j.id, x.n,
         row_number() over (partition by j.series_id, j.date order by x.n desc, j.ctid) as rn
    from jobs j cross join lateral (select count(*) as n from applications a where a.job_id = j.id and a.status <> 'cancelled') x
   where j.series_id is not null)
update jobs j set series_id = null, status = case when r.n = 0 then 'closed'::job_status_t else j.status end
  from ranked r where r.id = j.id and r.rn > 1;
create unique index if not exists jobs_series_date_key on jobs (series_id, date) where series_id is not null;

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
    and not exists (select 1 from jobs j where j.series_id = s.id and j.date = d::date)
  order by s.id, d
  on conflict (series_id, date) where series_id is not null do nothing;
  get diagnostics v = row_count;
  return v;
end $$;

-- ───────── 5) 바로 확정: 켜 둔 가게만, 서로 기다리다 멈추지 않는 잠금으로 ─────────
create or replace function auto_confirm_on_apply() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_store stores; v_taken int; v_done int;
begin
  select s.* into v_store from stores s join jobs j on j.store_id = s.id where j.id = new.job_id;
  if not (v_store.auto_confirm_first or v_store.auto_confirm_regulars) then return new; end if;
  if store_suspended(v_store.id) then return new; end if;
  select * into v_job from jobs where id = new.job_id for no key update;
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

-- ───────── 6) 탈퇴한 계정 ─────────
create or replace function guard_withdrawn() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from profiles where id = auth.uid() and withdrawn_at is not null) then
    raise exception '탈퇴한 계정이에요';
  end if;
  return new;
end $$;
revoke all on function guard_withdrawn() from public, anon, authenticated;
drop trigger if exists trg_withdrawn_apply on applications;
create trigger trg_withdrawn_apply before insert on applications for each row execute function guard_withdrawn();
drop trigger if exists trg_withdrawn_store on stores;
create trigger trg_withdrawn_store before insert or update on stores for each row execute function guard_withdrawn();
drop trigger if exists trg_withdrawn_profile on profiles;
create trigger trg_withdrawn_profile before update on profiles for each row
  when (old.withdrawn_at is not null) execute function guard_withdrawn();

-- ───────── 7) 바뀐 게 없으면 성공으로 보이지 않게 (같은 버튼을 두 번 누른 건 괜찮아요) ─────────
create or replace function check_out(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update applications set status = 'checked_out', check_out_at = now()
   where id = p_app and senior_id = auth.uid() and status = 'checked_in';
  if not found and not exists (select 1 from applications where id = p_app and senior_id = auth.uid() and status in ('checked_out', 'completed')) then
    raise exception '출근한 근무만 퇴근할 수 있어요. 화면을 새로 고쳐 주세요';
  end if;
end $$;

create or replace function complete_application(p_app uuid, p_method payout_method_t default 'direct') returns void
language plpgsql security definer set search_path = public as $$
declare v_wage int; v_fee int;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  update applications set status = 'completed' where id = p_app and status in ('checked_in', 'checked_out');
  if not found then
    if exists (select 1 from applications where id = p_app and status = 'completed') then return; end if;
    raise exception '출근한 근무만 마무리할 수 있어요. 화면을 새로 고쳐 주세요';
  end if;
  select job_pay(j.hourly_wage, j.start_time, j.end_time, j.five_plus) into v_wage
    from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  v_fee := least(floor(v_wage * 0.1 / 10) * 10, 5000);
  insert into settlements (application_id, method, wage, fee, state)
  values (p_app, p_method, v_wage, v_fee, case when p_method = 'direct' then 'waiting_owner_transfer'::settlement_state_t else 'held'::settlement_state_t end)
  on conflict (application_id) do nothing;
end $$;

-- ───────── 8) 색인: 내 신청·내 공고·내 가게를 찾는 길 ─────────
create index if not exists applications_senior_idx on applications (senior_id);
create index if not exists jobs_store_date_idx on jobs (store_id, date);
create index if not exists stores_owner_idx on stores (owner_id);
create index if not exists unconfirm_log_store_idx on unconfirm_log (store_id, at);

-- ───────── 9) 앞으로 만드는 함수도 로그인한 사람만 (0015의 in schema 방식은 효과가 없었어요) ─────────
alter default privileges revoke execute on functions from public;
revoke execute on function mark_notifications_read(uuid[]), save_push_subscription(text, text, text), delete_push_subscription(text) from public, anon;
