-- 0023 공고 내리기 알림, 운영자 공고 내리기, 계약서 원본 보관, 가게 정보 바꾸기 규칙 (2026-12-22)
-- 1) 운영자가 거짓·과장 공고를 내릴 수 있게 (직업안정법 시행규칙의 공고 확인 의무 대비)
-- 2) 공고가 내려가면 신청한 분께 알림. 확정한 분이 있으면 사장님이 바로 못 내려요
-- 3) 계약서에 동의한 그때의 내용을 그대로 보관 (나중에 가게 이름·주소를 바꿔도 계약서는 안 바뀌게)
-- 4) 확정된 근무가 남아 있으면 가게 위치를 못 바꾸고, 가게 이름을 바꾸면 사업자 확인을 다시 받아요
-- 5) 현장 좌표를 몰래 옮기지 못하게  6) 적는 칸 길이·형식 확인, 채용 제안 되풀이 막기
-- 7) 서버 알림의 옛 이름(감자일손)을 하루일손으로
-- 앱은 이 파일을 적용하기 전에도 그대로 돌아가요 (없는 칸·함수는 건너뛰어요).

-- ───────── 1·2) 공고 내리기 ─────────
alter table jobs add column if not exists taken_down_at timestamptz; -- 운영자가 내린 시각 (사장님이 다시 못 열어요)

create or replace function guard_job_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.taken_down_at := null;
    return new;
  end if;
  new.taken_down_at := old.taken_down_at;
  if old.taken_down_at is not null then
    new.status := 'closed';
    new.series_id := old.series_id; -- 반복에서 떼어 내면 같은 날 공고가 다시 만들어져요
  end if;
  if new.status = 'closed' and old.status <> 'closed' and job_starts_at(old.date, old.start_time) > now()
     and exists (select 1 from applications where job_id = old.id and status in ('confirmed', 'checked_in')) then
    raise exception '확정한 분이 있어요. 먼저 확정을 취소해 주세요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_job_close on jobs;
-- 이름 순서로 실행돼요: trg_guard_job_update 가 상태를 다시 정한 뒤에 확인하도록 z 를 붙였어요
drop trigger if exists trg_z_guard_job_close on jobs;
create trigger trg_z_guard_job_close before insert or update on jobs for each row execute function guard_job_close();

create or replace function notify_job_closed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if job_starts_at(new.date, new.start_time) > now() then
    perform notify(a.senior_id, 'job_closed', '신청한 공고가 내려갔어요',
              s.name || ' · ' || new.task || ' · ' || k_when(new.date, new.start_time) || E'\n다른 일을 찾아보세요.', '/s/jobs', 'closed:' || a.id || ':' || to_char(now(), 'YYYYMMDDHH24'))
       from applications a join stores s on s.id = new.store_id
      where a.job_id = new.id and a.status = 'applied';
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_job_closed on jobs;
create trigger trg_notify_job_closed after update of status on jobs for each row
  when (new.status = 'closed' and old.status <> 'closed') execute function notify_job_closed();

create or replace function admin_jobs() returns table (id uuid, task text, date date, start_time time, end_time time, hourly_wage int, headcount int,
  note text, work_address text, status text, store_name text, biz_status text, applied int, confirmed int)
language sql stable security definer set search_path = public as $$
  select j.id, j.task, j.date, j.start_time, j.end_time, j.hourly_wage, j.headcount, j.note, j.work_address, j.status::text, s.name, s.biz_status,
         (select count(*)::int from applications a where a.job_id = j.id and a.status = 'applied'),
         (select count(*)::int from applications a where a.job_id = j.id and a.status in ('confirmed', 'checked_in'))
    from jobs j join stores s on s.id = j.store_id
   where is_admin() and j.status <> 'closed' and j.date >= (now() at time zone 'Asia/Seoul')::date
   order by (s.biz_status = 'verified'), j.date, j.start_time
   limit 200 $$;

-- 운영자: 공고 내리기. 확정된 분은 기록 없이(free) 취소하고 알려요. 이미 출근한 근무가 있으면 못 내려요.
-- 매주 반복 공고면 반복을 끄고, 아직 시작하지 않은 다른 날짜 공고도 함께 내려요
create or replace function admin_close_job(p_job uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs; r jobs; v_owner uuid; v_ids uuid[]; v_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if v_reason = '' then raise exception '사장님께 보낼 이유를 적어 주세요'; end if;
  select * into j from jobs where id = p_job;
  if not found then raise exception '공고를 찾을 수 없어요'; end if;
  if j.series_id is not null then update job_series set active = false where id = j.series_id; end if;
  select array_agg(id) into v_ids from jobs
   where id = p_job or (series_id = j.series_id and status <> 'closed' and job_starts_at(date, start_time) > now());
  -- 신청 취소·출근과 같은 순서(신청 → 공고)로 잠가서 서로 기다리다 멈추지 않게
  perform 1 from applications where job_id = any (v_ids) order by id for update;
  perform 1 from jobs where id = any (v_ids) order by id for update;
  if exists (select 1 from applications where job_id = p_job and status in ('checked_in', 'checked_out', 'completed')) then
    raise exception '이미 출근한 분이 있는 공고는 내릴 수 없어요';
  end if;
  for r in select * from jobs where id = any (v_ids) order by id loop
    continue when exists (select 1 from applications where job_id = r.id and status in ('checked_in', 'checked_out', 'completed'));
    update jobs set status = 'closed', taken_down_at = now() where id = r.id;
    perform notify(a.senior_id, 'job_closed', '확정된 일이 취소됐어요',
              k_when(r.date, r.start_time) || ' ' || r.task || E'\n운영자가 공고를 내렸어요. 취소 기록은 남지 않아요.', '/s/jobs', 'down:' || a.id)
       from applications a where a.job_id = r.id and a.status = 'confirmed';
    update applications set status = 'cancelled', cancelled_at = now(), cancel_kind = 'free' where job_id = r.id and status = 'confirmed';
  end loop;
  select owner_id into v_owner from stores where id = j.store_id;
  perform notify(v_owner, 'job_closed', '운영자가 공고를 내렸어요',
            k_when(j.date, j.start_time) || ' ' || j.task || case when j.series_id is not null then ' (매주 반복 공고 모두)' else '' end
              || E'\n이유: ' || v_reason, '/help?r=owner', 'down:' || p_job);
end $$;

-- 운영자가 내린 공고의 취소는 사장님께 '못 온대요, 다시 열었어요'라고 알리지 않아요 (0019 함수에 첫 확인만 추가)
create or replace function notify_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jobs; s stores; v_name text; v_when text; v_place text;
begin
  select * into j from jobs where id = new.job_id;
  select * into s from stores where id = j.store_id;
  if tg_op = 'UPDATE' and new.status = 'cancelled' and j.taken_down_at is not null then return new; end if;
  v_when := k_when(j.date, j.start_time);
  v_place := s.name || ' · ' || j.task;
  select name into v_name from profiles where id = new.senior_id;

  if tg_op = 'INSERT' then
    if new.status = 'confirmed' then
      perform notify(new.senior_id, 'confirmed', '확정됐어요! ' || v_when,
        v_place || E'\n출근 전에 내 일정에서 근로계약서에 동의해 주세요.', '/s/shifts');
      perform notify(s.owner_id, 'auto_confirmed', '일손 1명이 바로 확정됐어요',
        v_when || ' ' || j.task || ' · 확정 설정에 따라 바로 확정됐어요.', '/o/jobs/' || j.id);
    elsif new.status = 'applied' then
      perform notify(s.owner_id, 'new_applicant', '새 지원자가 있어요',
        v_when || ' ' || j.task || ' 공고에 1명이 신청했어요. 보고 확정해 주세요.', '/o/jobs/' || j.id);
    end if;
    return new;
  end if;

  if old.job_changed_at is null and new.job_changed_at is not null and new.status in ('applied', 'confirmed') then
    perform notify(new.senior_id, 'job_changed', '일 조건이 바뀌었어요',
      v_place || ' · ' || v_when || E'\n바뀐 내용을 보고 할지 말지 골라 주세요.', '/s/shifts');
  end if;

  if old.status = new.status then return new; end if;

  if new.status = 'confirmed' and old.status = 'applied' then
    perform notify(new.senior_id, 'confirmed', '확정됐어요! ' || v_when,
      v_place || E'\n출근 전에 내 일정에서 근로계약서에 동의해 주세요.', '/s/shifts');
  elsif new.status = 'applied' and old.status = 'confirmed' then
    perform notify(new.senior_id, 'unconfirmed', '확정이 취소됐어요',
      v_place || ' · ' || v_when || E'\n사장님이 확정을 취소했어요. 다른 일을 찾아보세요.', '/s/jobs');
  elsif new.status = 'cancelled' and old.status = 'confirmed' then
    perform notify(s.owner_id, 'cancelled', '확정된 일손 1명이 못 온대요',
      v_when || ' ' || j.task || E'\n공고를 다시 모집 중으로 열었어요.'
        || case when new.cancel_kind = 'very_late' then ' 급하면 지원자 목록을 확인해 주세요.' else '' end,
      '/o/jobs/' || j.id);
  elsif new.status = 'cancelled' then
    perform notify(s.owner_id, 'cancelled', '지원이 취소됐어요',
      v_when || ' ' || j.task || ' 공고에서 1명이 신청을 취소했어요.', '/o/jobs/' || j.id);
  elsif new.status = 'checked_in' and old.status = 'confirmed' then
    perform notify(s.owner_id, 'checked_in', coalesce(v_name, '일손') || ' 님이 출근했어요',
      j.task || ' · ' || to_char(now() at time zone 'Asia/Seoul', 'HH24:MI') || ' 출근', '/o/today', 'in:' || new.id);
  elsif new.status = 'checked_out' and old.status = 'checked_in' then
    perform notify(s.owner_id, 'checked_out', coalesce(v_name, '일손') || ' 님이 퇴근했어요',
      j.task || E' · 근무 시간을 확인해 주세요.', '/o/review/' || new.id, 'out:' || new.id);
  elsif new.status = 'completed' then
    perform notify(new.senior_id, 'completed', '수고하셨어요! 근무 확인이 끝났어요',
      v_place || E'\n급여는 사장님이 직접 보내 드려요.', '/s/me');
  elsif new.status = 'no_show' then
    perform notify(new.senior_id, 'no_show', '노쇼(결근)로 기록됐어요',
      v_place || ' · ' || v_when || E'\n30일 안에 2번이면 7일 동안 신청을 못 해요. 사정이 있었다면 눌러서 알려 주세요.',
      '/report?t=application&id=' || new.id || '&k=inquiry');
  end if;
  return new;
end $$;

-- ───────── 3) 계약서 원본 ─────────
alter table applications add column if not exists contract_snapshot jsonb;

create or replace function agree_contract(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update applications a set contract_agreed_at = now(), contract_snapshot = jsonb_build_object(
      'store', s.name, 'address', s.address, 'worker', p.name, 'task', j.task, 'date', j.date,
      'start', to_char(j.start_time, 'HH24:MI'), 'end', to_char(j.end_time, 'HH24:MI'),
      'wage', j.hourly_wage, 'fivePlus', j.five_plus, 'workAddress', j.work_address)
    from jobs j join stores s on s.id = j.store_id, profiles p
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed' and a.contract_agreed_at is null
     and j.id = a.job_id and p.id = a.senior_id;
  if not found and not exists (select 1 from applications where id = p_app and senior_id = auth.uid() and contract_agreed_at is not null) then
    raise exception '확정된 일만 계약할 수 있어요';
  end if;
end $$;

create or replace function purge_withdrawn() returns int
language plpgsql security definer set search_path = public as $$
declare n int; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is not null and not is_admin() then raise exception 'not allowed'; end if;
  update applications set contract_snapshot = null
   where contract_snapshot is not null
     and senior_id in (select id from profiles where withdrawn_at is not null and retain_until < v_today);
  update profiles set name = '탈퇴한 회원', retain_until = null
   where withdrawn_at is not null and retain_until is not null and retain_until < v_today;
  get diagnostics n = row_count;
  return n;
end $$;

-- 일한 기록 없이 탈퇴한 분은 이름을 바로 지우므로, 계약서 원본에 남은 이름도 함께 지워요
create or replace function clear_contracts_on_withdraw() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update applications set contract_snapshot = null where senior_id = new.id and contract_snapshot is not null;
  return new;
end $$;
drop trigger if exists trg_clear_contracts_on_withdraw on profiles;
create trigger trg_clear_contracts_on_withdraw after update of withdrawn_at on profiles for each row
  when (new.withdrawn_at is not null and new.retain_until is null) execute function clear_contracts_on_withdraw();

-- ───────── 4) 가게 정보 ─────────
create or replace function guard_store_move() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  -- 처음 위치를 저장하는 것은 언제든 괜찮아요
  if (new.address is distinct from old.address or (old.lat is not null and (new.lat, new.lng) is distinct from (old.lat, old.lng)))
     and exists (select 1 from applications a join jobs j on j.id = a.job_id
                  where j.store_id = old.id and a.status in ('confirmed', 'checked_in') and j.work_address is null
                    and j.date >= (now() at time zone 'Asia/Seoul')::date) then
    raise exception '확정된 근무가 남아 있어서 가게 위치를 바꿀 수 없어요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_store_move on stores;
create trigger trg_guard_store_move before update on stores for each row execute function guard_store_move();

create or replace function guard_biz_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.biz_status := 'pending';
  elsif new.biz_no is distinct from old.biz_no then
    new.biz_status := 'pending';
  elsif new.name is distinct from old.name and old.biz_status = 'verified' then
    new.biz_status := 'pending'; -- 확인받은 뒤 다른 가게 이름으로 바꾸는 것 방지
  else
    new.biz_status := old.biz_status;
  end if;
  return new;
end $$;

-- ───────── 5) 현장 좌표도 근무 조건: 몰래 옮겨서 출근을 막고 노쇼로 남기는 것 방지 (0021 함수에 좌표 추가) ─────────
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
  v_changed := (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.headcount, new.note, new.todos, new.work_address, new.work_lat, new.work_lng)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.headcount, old.note, old.todos, old.work_address, old.work_lat, old.work_lng);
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

create or replace function notify_job_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.work_address)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.work_address)
     or (old.work_lat is not null and (new.work_lat, new.work_lng) is distinct from (old.work_lat, old.work_lng)) then
    update applications set job_changed_at = now(),
           contract_agreed_at = case when status = 'confirmed' then null else contract_agreed_at end,
           agreed_start_at = case when status = 'confirmed' then coalesce(agreed_start_at, job_starts_at(old.date, old.start_time)) end
     where job_id = new.id and status in ('applied', 'confirmed');
  end if;
  return new;
end $$;

-- ───────── 6) 적는 칸 확인 (앱을 거치지 않고 바로 보내도 막히게) ─────────
create or replace function clean_text(p text, p_max int) returns boolean
language sql immutable as $$ select char_length(btrim(p)) between 1 and p_max and p !~ '[[:cntrl:]]' and btrim(p) !~ '^[=+@-]' $$;

create or replace function guard_profile_text() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('gamjailson.withdraw', true), '') = 'on' then return new; end if;
  if (tg_op = 'INSERT' or new.name is distinct from old.name) and not coalesce(clean_text(new.name, 20), false) then
    raise exception '성함을 다시 확인해 주세요 (20자까지)';
  end if;
  if (tg_op = 'INSERT' or new.phone is distinct from old.phone) and new.phone !~ '^010-?[0-9]{4}-?[0-9]{4}$' then
    raise exception '010으로 시작하는 휴대폰 번호를 적어 주세요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_text on profiles;
create trigger trg_guard_profile_text before insert or update on profiles for each row execute function guard_profile_text();

create or replace function guard_senior_text() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('gamjailson.withdraw', true), '') = 'on' then return new; end if;
  if char_length(coalesce(new.experience, '')) > 100 or char_length(new.district) > 20 or char_length(new.age_band) > 30
     or coalesce(array_length(new.wanted_tasks, 1), 0) > 3 or char_length(array_to_string(new.wanted_tasks, '')) > 60 then
    raise exception '너무 길게 적은 칸이 있어요. 조금 줄여 주세요';
  end if;
  if tg_op = 'UPDATE' then new.disclosure_agreed_at := old.disclosure_agreed_at; end if;
  return new;
end $$;
drop trigger if exists trg_guard_senior_text on seniors;
create trigger trg_guard_senior_text before insert or update on seniors for each row execute function guard_senior_text();

create or replace function guard_store_text() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if (tg_op = 'INSERT' or new.name is distinct from old.name) and not coalesce(clean_text(new.name, 40), false) then raise exception '가게 이름을 다시 확인해 주세요 (40자까지)'; end if;
  if (tg_op = 'INSERT' or new.address is distinct from old.address) and not coalesce(clean_text(new.address, 120), false) then raise exception '가게 주소를 다시 확인해 주세요'; end if;
  if (tg_op = 'INSERT' or new.biz_no is distinct from old.biz_no) and coalesce(new.biz_no, '') !~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$' then raise exception '사업자등록번호를 다시 확인해 주세요'; end if;
  if (tg_op = 'INSERT' or (new.lat, new.lng) is distinct from (old.lat, old.lng)) and not (new.lat between 32 and 39.5 and new.lng between 124 and 132.5) then raise exception '가게 위치를 다시 저장해 주세요'; end if;
  return new;
end $$;
drop trigger if exists trg_guard_store_text on stores;
create trigger trg_guard_store_text before insert or update on stores for each row execute function guard_store_text();

-- 채용 제안: 한 분께 답을 기다리는 제안은 하나만, 한 번 보낸 뒤 30일은 다시 못 보내요
create or replace function guard_hire_proposal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  -- 우리 가게가 아니면 여기서 알려 주지 않고 접근 규칙(RLS)이 막게 둬요
  if not exists (select 1 from stores where id = new.store_id and owner_id = auth.uid()) then return new; end if;
  new.status := 'proposed';
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext(new.store_id::text || new.senior_id::text));
  if exists (select 1 from hire_proposals where store_id = new.store_id and senior_id = new.senior_id
              and (status = 'proposed' or created_at > now() - interval '30 days')) then
    raise exception '이미 제안을 보냈어요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_hire_proposal on hire_proposals;
create trigger trg_guard_hire_proposal before insert on hire_proposals for each row execute function guard_hire_proposal();

-- 채용 제안에 답하면 사장님께 알려요
create or replace function notify_hire_answer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify((select owner_id from stores where id = new.store_id), 'hire_answer',
    case when new.status = 'accepted' then '정식 채용 제안에 좋다고 답했어요' else '정식 채용 제안에 답이 왔어요' end,
    case when new.status = 'accepted' then '전화로 일하는 날과 급여를 정해 주세요.' else '이번에는 어렵다고 하셨어요.' end, '/o/today', 'hire:' || new.id);
  return new;
end $$;
drop trigger if exists trg_notify_hire_answer on hire_proposals;
create trigger trg_notify_hire_answer after update of status on hire_proposals for each row
  when (old.status = 'proposed' and new.status in ('accepted', 'declined')) execute function notify_hire_answer();

-- ───────── 6-2) 가게 밖에서도 가입할 수 있게: 위치는 나중에. 그전에는 QR 로만 출근 (0015 함수에 확인만 추가) ─────────
alter table stores alter column lat drop not null;
alter table stores alter column lng drop not null;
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
      if v_lat is null or v_lng is null then raise exception '이 가게는 출근 QR을 찍어서 출근해 주세요'; end if;
    end if;
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_lat) / 2), 2) +
      cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2)));
    if v_dist > 200 then raise exception '일하는 곳과 너무 멀어요 (200m 안에서 눌러 주세요)'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;

-- ───────── 6-3) 같은 시간에 두 곳이 확정되지 않게 ─────────
create or replace function guard_double_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  perform pg_advisory_xact_lock(hashtext('book:' || new.senior_id::text));
  select * into j from jobs where id = new.job_id;
  if exists (select 1 from applications a join jobs o on o.id = a.job_id
              where a.senior_id = new.senior_id and a.id <> new.id and a.status in ('confirmed', 'checked_in')
                and o.date = j.date and o.start_time < j.end_time and j.start_time < o.end_time) then
    if new.senior_id = auth.uid() then raise exception '같은 시간에 이미 확정된 일이 있어요'; end if;
    raise exception '이 시간에 다른 일이 확정된 분이에요. 다른 지원자를 골라 주세요';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_double_booking on applications;
create trigger trg_guard_double_booking before update of status on applications for each row
  when (new.status = 'confirmed' and old.status = 'applied') execute function guard_double_booking();

-- ───────── 6-4) 출근 버튼을 못 누르고 일한 분: 사장님이 공고 시간대로 기록 (노쇼로만 남던 문제) ─────────
create or replace function mark_attended(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a applications; j jobs;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select * into a from applications where id = p_app for update;
  if a.status <> 'confirmed' then raise exception '이미 출근했거나 취소된 근무예요. 화면을 새로 고쳐 주세요'; end if;
  select * into j from jobs where id = a.job_id;
  if job_starts_at(j.date, j.end_time) > now() then raise exception '근무 시간이 끝난 뒤에 누를 수 있어요'; end if;
  update applications set status = 'checked_out', check_in_at = job_starts_at(j.date, j.start_time), check_out_at = job_starts_at(j.date, j.end_time) where id = p_app;
end $$;

-- ───────── 6-5) 연락처는 근무일 7일 뒤까지만 (개인정보처리방침과 같게). 정식 채용 제안에 좋다고 하면 90일까지 ─────────
create or replace function contact_open(p_app uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select j.date >= (now() at time zone 'Asia/Seoul')::date - 7
      or exists (select 1 from hire_proposals h where h.store_id = j.store_id and h.senior_id = a.senior_id and h.status = 'accepted' and h.created_at > now() - interval '90 days')
    from applications a join jobs j on j.id = a.job_id where a.id = p_app $$;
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
      count(*) filter (where a.excused_at is null and (a.status = 'no_show' or (a.status = 'cancelled' and a.cancel_kind = 'very_late')))::int as no_show,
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
    case when a.status in ('confirmed','checked_in','checked_out','completed') and contact_open(a.id) then p.phone end,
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
create or replace function my_shifts() returns table (
  application_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  contract_agreed_at timestamptz, job_id uuid, owner_phone text)
language sql security definer set search_path = public as $$
  select a.id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.contract_agreed_at, a.job_id,
         case when a.status in ('confirmed','checked_in','checked_out','completed') and contact_open(a.id) then p.phone end
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id join profiles p on p.id = s.owner_id
  where a.senior_id = auth.uid() and a.status <> 'cancelled' and j.date >= current_date - 1
  order by j.date, j.start_time $$;
create or replace function store_shifts(p_store uuid, p_date date) returns table (
  application_id uuid, job_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  senior_id uuid, name text, age_band text, phone text)
language sql security definer set search_path = public as $$
  select a.id, a.job_id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.senior_id,
         left(p.name, 1) || '○' || right(p.name, 1), sn.age_band, case when contact_open(a.id) then p.phone end
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
  join profiles p on p.id = a.senior_id join seniors sn on sn.id = a.senior_id
  where s.id = p_store and s.owner_id = auth.uid() and j.date = p_date
    and a.status in ('confirmed','checked_in','checked_out','completed','no_show') $$;

-- ───────── 7) 이름 ─────────
create or replace function send_test_notification() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  return notify(auth.uid(), 'test', '알림이 잘 와요 👍', '하루일손 알림을 이 휴대폰으로 받을 수 있어요.', '/alarms',
                'test:' || auth.uid() || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
end $$;

create or replace function admin_suspend(p_user uuid, p_days int, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if p_user = auth.uid() then raise exception '내 계정은 멈출 수 없어요'; end if;
  if p_days <= 0 then
    delete from suspensions where user_id = p_user;
    perform notify(p_user, 'suspension', '이용 정지가 풀렸어요', '다시 하루일손을 쓸 수 있어요.', '/help');
    return;
  end if;
  insert into suspensions (user_id, until, reason) values (p_user, now() + make_interval(days => least(p_days, 3650)), left(coalesce(p_reason, ''), 200))
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, created_at = now();
  update jobs set status = 'closed'
   where status = 'open' and date >= (now() at time zone 'Asia/Seoul')::date
     and store_id in (select id from stores where owner_id = p_user);
  perform notify(p_user, 'suspension', '이용이 잠시 멈췄어요',
    to_char((now() + make_interval(days => least(p_days, 3650))) at time zone 'Asia/Seoul', 'MM/DD') || ' 까지 신청·공고를 할 수 없어요. 궁금하면 고객센터로 문의해 주세요.', '/help');
end $$;

revoke all on function guard_job_close(), notify_job_closed(), guard_store_move(), clean_text(text, int), guard_profile_text(), guard_senior_text(),
  guard_store_text(), guard_hire_proposal(), notify_hire_answer(), clear_contracts_on_withdraw(), guard_double_booking(), contact_open(uuid) from public, anon, authenticated;
revoke all on function admin_jobs(), admin_close_job(uuid, text), mark_attended(uuid) from public, anon;
grant execute on function admin_jobs(), admin_close_job(uuid, text), mark_attended(uuid) to authenticated;
