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
