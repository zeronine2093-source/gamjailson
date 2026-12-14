-- 0017 알림: 앱 안 알림함 + 휴대폰 알림(웹 푸시) + 출근 전 리마인더
-- 원칙
--  1) 알림은 서버(트리거·예약 작업)만 만들어요. 사용자는 내 알림을 읽고 '읽음' 표시만 해요.
--  2) 휴대폰 알림은 Edge Function 'push' 가 보내요. 알림이 생기면 pg_net 으로 그 함수를 깨워요.
--     VAPID 비밀키는 함수가 처음 실행될 때 직접 만들어 push_keys 표에 넣어요 (저장소·사람 손에 안 남아요).
--  3) 잠금 화면에 보일 수 있으니, 지원자 이름·전화번호는 알림 문구에 넣지 않아요.
--  4) 카카오 알림톡·문자는 유료 계약 뒤에 붙여요 (notifications.channel 자리만 있어요).

-- ───────── 표 ─────────
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text not null default '',          -- 앱 안 주소 (#/ 뒤), 예: /s/shifts
  dedupe_key text unique,                 -- 같은 리마인더 두 번 안 보내기
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz                   -- 휴대폰 알림 보낸 시각 (Edge Function 이 표시)
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
alter table notifications enable row level security;
drop policy if exists notifications_own on notifications;
create policy notifications_own on notifications for select to authenticated using (user_id = auth.uid());
revoke all on notifications from anon, authenticated;
grant select on notifications to authenticated;
grant all on notifications to service_role;

create table if not exists push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);
alter table push_subscriptions enable row level security; -- 정책 없음: 아래 함수로만
revoke all on push_subscriptions from anon, authenticated;
grant all on push_subscriptions to service_role;

-- 휴대폰 알림 서명 키 (Edge Function 만 읽고 씀)
create table if not exists push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
alter table push_keys enable row level security;
revoke all on push_keys from anon, authenticated;
grant all on push_keys to service_role;

-- 휴대폰 알림 함수 주소 (프로젝트 주소는 비밀이 아니에요. 앱 빌드에도 들어 있어요)
create table if not exists app_config (key text primary key, value text not null);
alter table app_config enable row level security;
revoke all on app_config from anon, authenticated;
grant all on app_config to service_role;
insert into app_config values ('push_url', 'https://hrlfkhaabffnpddvnuxg.supabase.co/functions/v1/push')
on conflict (key) do nothing;

-- ───────── 사용자용 함수 ─────────
create or replace function mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public as $$
  update notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids)) $$;

create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception '휴대폰 알림 정보가 올바르지 않아요';
  end if;
  -- 한 휴대폰에서 다른 계정으로 바꿔 로그인하면 그 계정으로 옮겨요
  insert into push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- 한 사람당 기기 5대까지 (오래된 것부터 지워요)
  delete from push_subscriptions where user_id = auth.uid() and endpoint in (
    select endpoint from push_subscriptions where user_id = auth.uid() order by created_at desc offset 5);
end $$;

create or replace function delete_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

-- ───────── 알림 만들기 (서버 안에서만) ─────────
create or replace function k_when(p_date date, p_time time) returns text
language sql stable as $$
  select case
    when p_date = (now() at time zone 'Asia/Seoul')::date then '오늘'
    when p_date = (now() at time zone 'Asia/Seoul')::date + 1 then '내일'
    else to_char(p_date, 'FMMM"월" FMDD"일"') || '(' || substr('일월화수목금토', extract(dow from p_date)::int + 1, 1) || ')'
  end || ' ' || to_char(p_time, 'HH24:MI') $$;

drop function if exists notify(uuid, text, text, text, text, text);
create function notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if p_user is null then return false; end if;
  insert into notifications (user_id, kind, title, body, link, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_link, p_dedupe)
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

-- 알림이 생기면 휴대폰 알림 함수 깨우기 (pg_net 이 없거나 실패해도 앱 안 알림은 그대로 남아요)
create or replace function push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  if not exists (select 1 from push_subscriptions where user_id = new.user_id) then return new; end if;
  select value into v_url from app_config where key = 'push_url';
  if v_url is null then return new; end if;
  begin
    perform net.http_post(url := v_url, body := jsonb_build_object('id', new.id),
                          headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 5000);
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists trg_push_on_notification on notifications;
create trigger trg_push_on_notification after insert on notifications for each row execute function push_on_notification();

-- 신청·확정·출근·퇴근·완료·결근이 바뀔 때마다
create or replace function notify_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jobs; s stores; v_name text; v_when text; v_place text;
begin
  select * into j from jobs where id = new.job_id;
  select * into s from stores where id = j.store_id;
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

  -- 사장님이 조건을 바꿨어요 (0010 트리거가 job_changed_at 을 찍어요)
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
  elsif new.status = 'cancelled' then
    perform notify(s.owner_id, 'cancelled', '지원이 취소됐어요',
      v_when || ' ' || j.task || ' 공고에서 1명이 신청을 취소했어요.', '/o/jobs/' || j.id);
  elsif new.status = 'checked_in' and old.status = 'confirmed' then
    perform notify(s.owner_id, 'checked_in', coalesce(v_name, '일손') || ' 님이 출근했어요',
      j.task || ' · ' || to_char(now() at time zone 'Asia/Seoul', 'HH24:MI') || ' 출근', '/o/today', 'in:' || new.id);
  elsif new.status = 'checked_out' then
    perform notify(s.owner_id, 'checked_out', coalesce(v_name, '일손') || ' 님이 퇴근했어요',
      j.task || E' · 근무 시간을 확인해 주세요.', '/o/review/' || new.id, 'out:' || new.id);
  elsif new.status = 'completed' then
    perform notify(new.senior_id, 'completed', '수고하셨어요! 근무 확인이 끝났어요',
      v_place || E'\n급여는 사장님이 직접 보내 드려요.', '/s/me');
  elsif new.status = 'no_show' then
    perform notify(new.senior_id, 'no_show', '결근으로 처리됐어요',
      v_place || ' · ' || v_when || E'\n잘못됐다면 사장님께 연락해 주세요.', '/s/shifts');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_application on applications;
create trigger trg_notify_application after insert or update on applications for each row execute function notify_application();

-- 정식 채용 제안이 오면
create or replace function notify_hire_proposal() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_store text;
begin
  select name into v_store from stores where id = new.store_id;
  perform notify(new.senior_id, 'hire_proposal', '정식 채용 제안이 왔어요',
    coalesce(v_store, '가게') || E'에서 함께 일하자고 해요. 앱에서 확인해 보세요.', '/s/me');
  return new;
end $$;
drop trigger if exists trg_notify_hire_proposal on hire_proposals;
create trigger trg_notify_hire_proposal after insert on hire_proposals for each row execute function notify_hire_proposal();

-- ───────── 리마인더 (5분마다) ─────────
create or replace function run_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_now timestamp := now() at time zone 'Asia/Seoul'; n int := 0;
begin
  for r in
    select a.id, a.senior_id, a.status, a.contract_agreed_at, j.date, j.start_time, j.task, j.id as job_id,
           (j.date + j.start_time) as starts, s.name as store, s.owner_id, p.name as senior_name
      from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
      left join profiles p on p.id = a.senior_id
     where a.status in ('confirmed', 'checked_out')
       and j.date between v_now::date - 1 and v_now::date + 1
  loop
    -- 일하는 분: 전날 저녁 6시 이후 "내일 일 있어요"
    if r.status = 'confirmed' and r.date = v_now::date + 1 and v_now::time >= '18:00' then
      if notify(r.senior_id, 'remind_tomorrow', '내일 일 있어요 · ' || to_char(r.start_time, 'HH24:MI'),
        r.store || ' · ' || r.task || case when r.contract_agreed_at is null then E'\n근로계약서 동의를 아직 안 하셨어요.' else '' end,
        '/s/shifts', 'd1:' || r.id) then n := n + 1; end if;
    end if;
    -- 일하는 분: 1시간 전
    if r.status = 'confirmed' and r.starts > v_now and r.starts <= v_now + interval '1 hour' then
      if notify(r.senior_id, 'remind_soon', '곧 출근이에요 · ' || to_char(r.start_time, 'HH24:MI'),
        r.store || ' · ' || r.task || E'\n도착하면 앱에서 출근 버튼을 눌러 주세요.', '/s/shifts', 'h1:' || r.id) then n := n + 1; end if;
    end if;
    -- 사장님: 시작 10분이 지났는데 출근 전
    if r.status = 'confirmed' and r.starts <= v_now - interval '10 minutes' and r.starts > v_now - interval '3 hours' then
      if notify(r.owner_id, 'late', coalesce(r.senior_name, '일손') || ' 님이 아직 출근 전이에요',
        to_char(r.start_time, 'HH24:MI') || ' 시작 · ' || r.task || E'\n전화해 보시고, 안 오시면 결근으로 표시해 주세요.',
        '/o/today', 'late:' || r.id) then n := n + 1; end if;
    end if;
  end loop;
  -- 사장님: 퇴근 후 2시간이 지났는데 근무 확인 전
  for r in
    select a.id, s.owner_id, j.task, p.name as senior_name
      from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
      left join profiles p on p.id = a.senior_id
     where a.status = 'checked_out' and a.check_out_at < now() - interval '2 hours'
       and a.check_out_at > now() - interval '3 days'
  loop
    if notify(r.owner_id, 'confirm_hours', '근무 확인을 기다리고 있어요',
      coalesce(r.senior_name, '일손') || ' 님 · ' || r.task || E'\n근무 시간을 확인해야 기록과 서류가 정리돼요.',
      '/o/review/' || r.id, 'cfm:' || r.id) then n := n + 1; end if;
  end loop;
  -- 90일 지난 읽은 알림은 정리
  delete from notifications where read_at is not null and created_at < now() - interval '90 days';
  return n;
end $$;

-- ───────── 권한 ─────────
-- 0015 에서 "로그인한 사람은 모든 함수 실행"으로 두었으니, 서버 전용 함수는 다시 막아요
revoke execute on function notify(uuid, text, text, text, text, text), run_reminders(), k_when(date, time),
  push_on_notification(), notify_application(), notify_hire_proposal() from public, anon, authenticated;
grant execute on function notify(uuid, text, text, text, text, text), run_reminders(), k_when(date, time) to service_role;
grant execute on function mark_notifications_read(uuid[]), save_push_subscription(text, text, text),
  delete_push_subscription(text) to authenticated;

-- ───────── 확장: 휴대폰 알림 호출(pg_net), 5분마다 리마인더(pg_cron) ─────────
-- Supabase 에는 둘 다 있어요. 내 컴퓨터 시험용 Postgres 엔 없어서 없으면 건너뛰어요.
do $$ begin
  begin create extension if not exists pg_net; exception when others then raise notice 'pg_net 없음: 휴대폰 알림은 건너뜀'; end;
  begin
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'gamjailson-reminders';
    perform cron.schedule('gamjailson-reminders', '*/5 * * * *', 'select public.run_reminders()');
  exception when others then raise notice 'pg_cron 없음: 리마인더 예약은 건너뜀 (%)', sqlerrm;
  end;
end $$;
