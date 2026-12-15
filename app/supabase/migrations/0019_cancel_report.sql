-- 0019 취소·노쇼 규칙 + 신고·문의 창구 (숫자는 src/domain/cancel.ts, src/domain/report.ts 와 같아요)
--
-- 일하는 분: 확정 전 취소는 자유. 확정 후 24시간 전까지 기록 없음, 24~3시간 전 '늦은 취소', 3시간 안·무단 불참 '노쇼'.
--            30일 안에 노쇼 2번(늦은 취소 3번 = 노쇼 1번)이면 마지막 일로부터 7일 동안 신청 못 해요.
-- 사장님:    확정 취소가 24시간 안이면 '사장님 늦은 취소'로 남아 일하는 분들에게 보여요 (최근 90일).
--            '안 왔어요'(노쇼)는 근무 시작 30분 뒤부터만.
-- 신고·문의: 앱 안 신고함. 신고한 사람은 운영자만 알아요. 운영자 답변은 알림함·휴대폰 알림으로 가요.
-- 운영자:    기록 지우기(사정 인정), 이용 정지/해제.

-- ───────── 1) 기록할 자리 ─────────
alter table applications add column if not exists cancelled_at timestamptz;
alter table applications add column if not exists cancel_kind text check (cancel_kind in ('free', 'late', 'very_late'));
alter table applications add column if not exists excused_at timestamptz;
alter table unconfirm_log add column if not exists kind text not null default 'free' check (kind in ('free', 'late', 'very_late'));

-- 운영자가 멈춘 계정 (사용자는 못 읽고 못 써요)
create table if not exists suspensions (
  user_id uuid primary key,
  until timestamptz not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table suspensions enable row level security;
revoke all on suspensions from anon, authenticated;
grant all on suspensions to service_role;

-- 근무 시작 시각 (한국 시간)
create or replace function job_starts_at(p_date date, p_start time) returns timestamptz
language sql immutable set search_path = public as $$ select (p_date + p_start) at time zone 'Asia/Seoul' $$;

create or replace function cancel_kind_for(p_start timestamptz) returns text
language sql stable set search_path = public as $$
  select case when p_start - now() >= interval '24 hours' then 'free'
              when p_start - now() >= interval '3 hours' then 'late'
              else 'very_late' end $$;

-- ───────── 2) 일하는 분 경고·신청 제한 ─────────
create or replace function senior_penalty(p_senior uuid)
returns table (strikes int, no_shows int, late_cancels int, blocked_until timestamptz, suspended_until timestamptz)
language sql stable security definer set search_path = public as $$
  with ev as (
    select case when a.status = 'no_show' then 'no_show' else a.cancel_kind end as kind,
           case when a.status = 'no_show' then job_starts_at(j.date, j.start_time) else a.cancelled_at end as at
      from applications a join jobs j on j.id = a.job_id
     where a.senior_id = p_senior and a.excused_at is null
       and (a.status = 'no_show' or (a.status = 'cancelled' and a.cancel_kind in ('late', 'very_late')))
  ), c as (
    select count(*) filter (where kind <> 'late')::int as ns,
           count(*) filter (where kind = 'late')::int as lc,
           max(at) as last
      from ev where at > now() - interval '30 days' and at <= now()
  )
  select c.ns + c.lc / 3, c.ns, c.lc,
         case when c.ns + c.lc / 3 >= 2 and c.last + interval '7 days' > now() then c.last + interval '7 days' end,
         (select s.until from suspensions s where s.user_id = p_senior and s.until > now())
    from c $$;

create or replace function my_penalty()
returns table (strikes int, no_shows int, late_cancels int, blocked_until timestamptz, suspended_until timestamptz)
language sql stable security definer set search_path = public as $$ select * from senior_penalty(auth.uid()) $$;

-- 신청: 경고가 쌓였거나 운영자가 멈춘 계정은 막아요 (나머지는 0015 그대로)
create or replace function apply_job(p_job uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_id uuid; v_status app_status_t; v_pen record;
begin
  if not exists (select 1 from seniors where id = auth.uid()) then raise exception '일하는 분으로 가입한 뒤 신청할 수 있어요'; end if;
  select * into v_pen from senior_penalty(auth.uid());
  if v_pen.suspended_until is not null then
    raise exception '운영자가 이용을 잠시 멈췄어요 (% 까지). 고객센터로 문의해 주세요', to_char(v_pen.suspended_until at time zone 'Asia/Seoul', 'MM/DD HH24:MI');
  end if;
  if v_pen.blocked_until is not null then
    raise exception '최근 30일에 노쇼가 쌓여서 % 까지 신청할 수 없어요. 사정이 있었다면 고객센터에 알려 주세요', to_char(v_pen.blocked_until at time zone 'Asia/Seoul', 'MM/DD HH24:MI');
  end if;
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

-- 취소: 확정된 일도 일하는 분이 직접 취소할 수 있어요. 어떻게 기록됐는지 돌려줘요.
drop function if exists cancel_application(uuid);
create function cancel_application(p_app uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a applications; j jobs; v_start timestamptz; v_kind text;
begin
  select * into a from applications where id = p_app and senior_id = auth.uid() for update;
  if not found then raise exception '신청을 찾을 수 없어요'; end if;
  select * into j from jobs where id = a.job_id;
  v_start := job_starts_at(j.date, j.start_time);
  if a.status = 'applied' or (a.status = 'confirmed' and a.job_changed_at is not null) then
    v_kind := 'free';
  elsif a.status = 'confirmed' then
    if v_start <= now() then raise exception '이미 시작 시간이 지났어요. 사장님께 전화로 알려 주세요'; end if;
    v_kind := cancel_kind_for(v_start);
  else
    raise exception '이미 출근했거나 끝난 일은 취소할 수 없어요';
  end if;
  update applications set status = 'cancelled', cancelled_at = now(), cancel_kind = v_kind where id = p_app;
  if v_start > now() then update jobs set status = 'open' where id = j.id and status = 'filled'; end if;
  return v_kind;
end $$;

-- 노쇼: 근무 시작 30분 뒤부터만
create or replace function mark_no_show(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select jb.* into j from applications a join jobs jb on jb.id = a.job_id where a.id = p_app;
  if now() < job_starts_at(j.date, j.start_time) + interval '30 minutes' then
    raise exception '근무 시작 30분 뒤부터 누를 수 있어요. 먼저 전화해 보세요';
  end if;
  update applications set status = 'no_show' where id = p_app and status = 'confirmed';
end $$;

-- ───────── 3) 사장님 확정 취소: 늦은 취소는 기록 ─────────
create or replace function unconfirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid; v_start timestamptz;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select j.store_id, job_starts_at(j.date, j.start_time) into v_store, v_start
    from applications a join jobs j on j.id = a.job_id where a.id = p_app and a.status = 'confirmed';
  if v_store is null then return; end if;
  if (select count(*) from unconfirm_log where store_id = v_store and at > now() - interval '7 days') >= 10 then
    raise exception '확정 취소가 너무 많아요. 일주일 뒤에 다시 하거나 고객센터로 문의해 주세요';
  end if;
  insert into unconfirm_log (store_id, application_id, kind) values (v_store, p_app, cancel_kind_for(v_start));
  update applications set status = 'applied', contract_agreed_at = null where id = p_app and status = 'confirmed';
  update jobs set status = 'open' where id = (select job_id from applications where id = p_app) and status = 'filled';
end $$;

-- 일하는 분이 공고에서 보는 '사장님 늦은 취소' (최근 90일)
create or replace function store_late_cancels(p_store uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from unconfirm_log
   where store_id = p_store and kind in ('late', 'very_late') and at > now() - interval '90 days' $$;

-- ───────── 4) 기록: 노쇼 = 무단 불참 + 3시간 안 취소 (운영자가 지운 건 빼고) ─────────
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
           count(*) filter (where a.excused_at is null and (a.status = 'no_show' or (a.status = 'cancelled' and a.cancel_kind = 'very_late')))::int as no_show,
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

-- ───────── 5) 운영자가 멈춘 사장님은 새 공고를 못 올려요 ─────────
create or replace function guard_job_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if exists (select 1 from stores s join suspensions x on x.user_id = s.owner_id
              where s.id = new.store_id and x.until > now()) then
    if auth.uid() = (select owner_id from stores where id = new.store_id) then
      raise exception '운영자가 이용을 잠시 멈췄어요. 고객센터로 문의해 주세요';
    end if;
    return null; -- 매주 반복 공고 채우기 등에서는 조용히 건너뛰어요
  end if;
  new.status := 'open';
  if new.priority_until is not null then new.priority_until := least(new.priority_until, now() + interval '24 hours'); end if;
  return new;
end $$;

-- ───────── 6) 신고·문의 ─────────
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid,                        -- 탈퇴해도 신고 기록은 남아요 (운영자만 봐요)
  reporter_role text not null,
  kind text not null check (kind in ('report', 'inquiry')),
  target_type text not null check (target_type in ('job', 'store', 'application', 'none')),
  target_id uuid,
  target_user_id uuid,                     -- 신고당한 사람 (운영자만 봐요)
  target_store_id uuid,
  application_id uuid,
  target_label text not null default '',   -- 신고한 사람에게 보여 줄 짧은 설명 (이름은 가려요)
  reason text not null check (length(reason) between 1 and 60),
  detail text not null default '' check (length(detail) <= 1000),
  status text not null default 'received' check (status in ('received', 'reviewing', 'done')),
  reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reports_reporter_idx on reports (reporter_id, created_at desc);
create index if not exists reports_target_idx on reports (target_user_id, created_at desc);
alter table reports enable row level security; -- 정책 없음: 아래 함수로만
revoke all on reports from anon, authenticated;
grant all on reports to service_role;

create or replace function submit_report(p_kind text, p_target text, p_target_id uuid, p_reason text, p_detail text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_role text; v_user uuid; v_store uuid; v_app uuid; v_label text := ''; v_id uuid; r record; v_admin uuid;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  select role into v_role from profiles where id = auth.uid();
  if v_role is null then raise exception '가입을 마친 뒤 보낼 수 있어요'; end if;
  if p_kind not in ('report', 'inquiry') or p_target not in ('job', 'store', 'application', 'none') then raise exception '입력한 내용을 다시 확인해 주세요'; end if;
  if (select count(*) from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception '오늘은 더 보낼 수 없어요. 급한 일이면 아래 긴급 전화번호로 연락해 주세요';
  end if;

  if p_target = 'job' then
    select s.owner_id, s.id, s.name || ' · ' || j.task || ' (' || to_char(j.date, 'MM/DD') || ')'
      into v_user, v_store, v_label from jobs j join stores s on s.id = j.store_id where j.id = p_target_id;
    if v_store is null then raise exception '공고를 찾을 수 없어요'; end if;
  elsif p_target = 'store' then
    select owner_id, id, name into v_user, v_store, v_label from stores where id = p_target_id;
    if v_store is null then raise exception '가게를 찾을 수 없어요'; end if;
  elsif p_target = 'application' then
    select a.id as app_id, a.senior_id, s.owner_id, s.id as store_id, s.name, j.task, j.date, p.name as senior_name
      into r from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
      left join profiles p on p.id = a.senior_id where a.id = p_target_id;
    if r.app_id is null then raise exception '근무를 찾을 수 없어요'; end if;
    v_app := r.app_id;
    if r.senior_id = auth.uid() then          -- 일하는 분이 가게를
      v_user := r.owner_id; v_store := r.store_id;
      v_label := r.name || ' · ' || r.task || ' (' || to_char(r.date, 'MM/DD') || ')';
    elsif r.owner_id = auth.uid() then         -- 사장님이 일하는 분을
      v_user := r.senior_id; v_store := null;
      v_label := left(coalesce(r.senior_name, '일하는 분'), 1) || '○○ 님 · ' || r.task || ' (' || to_char(r.date, 'MM/DD') || ')';
    else
      raise exception '함께 일한 근무만 신고할 수 있어요';
    end if;
  end if;
  if v_user = auth.uid() then raise exception '내 공고·가게는 신고할 수 없어요'; end if;

  insert into reports (reporter_id, reporter_role, kind, target_type, target_id, target_user_id, target_store_id, application_id, target_label, reason, detail)
  values (auth.uid(), v_role, p_kind, p_target, case when p_target = 'none' then null else p_target_id end, v_user, v_store, v_app, coalesce(v_label, ''),
          left(btrim(p_reason), 60), left(btrim(coalesce(p_detail, '')), 1000))
  returning id into v_id;

  for v_admin in select id from profiles where role = 'admin' loop
    perform notify(v_admin, 'report_new', case when p_kind = 'report' then '새 신고가 들어왔어요' else '새 문의가 들어왔어요' end,
      left(btrim(p_reason), 60), '/admin', 'rep:' || v_id || ':' || v_admin);
  end loop;
  return v_id;
end $$;

-- 내가 보낸 신고·문의 (신고당한 사람 정보는 빼고)
create or replace function my_reports()
returns table (id uuid, kind text, reason text, detail text, status text, reply text, created_at timestamptz, target_label text)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.reason, r.detail, r.status, r.reply, r.created_at, r.target_label
    from reports r where r.reporter_id = auth.uid() order by r.created_at desc limit 50 $$;

-- ───────── 7) 운영자: 신고함 ─────────
create or replace function admin_reports()
returns table (id uuid, kind text, reporter_id uuid, reporter_role text, reporter_name text, target_type text, target_label text,
               target_user_id uuid, target_name text, target_role text, target_reports int, application_id uuid,
               reason text, detail text, status text, reply text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.reporter_id, r.reporter_role, rp.name, r.target_type, r.target_label,
         r.target_user_id, tp.name, tp.role::text,
         (select count(*)::int from reports x where x.kind = 'report' and x.target_user_id = r.target_user_id and x.created_at > now() - interval '90 days'),
         r.application_id, r.reason, r.detail, r.status, r.reply, r.created_at
    from reports r
    left join profiles rp on rp.id = r.reporter_id
    left join profiles tp on tp.id = r.target_user_id
   where is_admin()
   order by (r.status = 'done'), r.created_at desc
   limit 200 $$;

create or replace function admin_set_report(p_id uuid, p_status text, p_reply text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('received', 'reviewing', 'done') then raise exception '입력한 내용을 다시 확인해 주세요'; end if;
  select * into r from reports where id = p_id for update;
  if not found then raise exception '신고를 찾을 수 없어요'; end if;
  update reports set status = p_status, reply = coalesce(left(v_reply, 1000), reply), updated_at = now() where id = p_id;
  if v_reply is not null and v_reply is distinct from r.reply then
    perform notify(r.reporter_id, 'report_reply', '보내신 ' || case when r.kind = 'report' then '신고' else '문의' end || '에 답변이 왔어요',
      left(v_reply, 120), '/help');
  elsif p_status = 'done' and r.status <> 'done' then
    perform notify(r.reporter_id, 'report_reply', '보내신 ' || case when r.kind = 'report' then '신고' else '문의' end || '를 처리했어요',
      r.reason, '/help');
  end if;
end $$;

-- 신고 3건 이상 쌓인 사람, 경고 3번 이상인 일하는 분, 멈춘 계정
create or replace function admin_flags()
returns table (user_id uuid, name text, role text, reports int, strikes int, suspended_until timestamptz)
language sql stable security definer set search_path = public as $$
  with rp as (
    select target_user_id as uid, count(*)::int as cnt from reports
     where kind = 'report' and target_user_id is not null and created_at > now() - interval '90 days' group by 1
  ), sk as (
    select a.senior_id as uid, (senior_penalty(a.senior_id)).strikes as strikes
      from (select distinct senior_id from applications
             where (status = 'no_show' or cancel_kind in ('late', 'very_late')) and excused_at is null) a
  )
  select p.id, p.name, p.role::text, coalesce(rp.cnt, 0), coalesce(sk.strikes, 0), su.until
    from profiles p
    left join rp on rp.uid = p.id
    left join sk on sk.uid = p.id
    left join suspensions su on su.user_id = p.id and su.until > now()
   where is_admin() and (coalesce(rp.cnt, 0) >= 3 or coalesce(sk.strikes, 0) >= 3 or su.until is not null)
   order by su.until nulls first, coalesce(rp.cnt, 0) + coalesce(sk.strikes, 0) desc $$;

-- 일하는 분의 노쇼·늦은 취소 기록 (최근 60일) → 사정이 맞으면 지워요
create or replace function admin_user_strikes(p_user uuid)
returns table (application_id uuid, kind text, at timestamptz, place text, excused boolean)
language sql stable security definer set search_path = public as $$
  select a.id, case when a.status = 'no_show' then 'no_show' else a.cancel_kind end,
         case when a.status = 'no_show' then job_starts_at(j.date, j.start_time) else a.cancelled_at end,
         s.name || ' · ' || j.task || ' (' || to_char(j.date, 'MM/DD') || ')', a.excused_at is not null
    from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where is_admin() and a.senior_id = p_user
     and (a.status = 'no_show' or (a.status = 'cancelled' and a.cancel_kind in ('late', 'very_late')))
     and j.date > current_date - 60
   order by 3 desc $$;

create or replace function admin_excuse(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_senior uuid;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update applications set excused_at = now() where id = p_app and excused_at is null
     and (status = 'no_show' or (status = 'cancelled' and cancel_kind in ('late', 'very_late')))
  returning senior_id into v_senior;
  if v_senior is not null then
    perform notify(v_senior, 'excused', '기록을 지웠어요', '사정을 확인하고 노쇼·늦은 취소 기록 1건을 지웠어요.', '/s/me');
  end if;
end $$;

-- 이용 정지 (p_days <= 0 이면 해제). 사장님이면 모집 중인 공고를 닫아요.
create or replace function admin_suspend(p_user uuid, p_days int, p_reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if p_user = auth.uid() then raise exception '내 계정은 멈출 수 없어요'; end if;
  if p_days <= 0 then
    delete from suspensions where user_id = p_user;
    perform notify(p_user, 'suspension', '이용 정지가 풀렸어요', '다시 감자일손을 쓸 수 있어요.', '/help');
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

-- ───────── 8) 알림 문구: 확정 후 취소, 노쇼 ─────────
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
  elsif new.status = 'checked_out' then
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

-- 리마인더: 사장님 '아직 출근 전' 문구만 30분 규칙에 맞췄어요 (나머지는 0017 그대로)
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
    if r.status = 'confirmed' and r.date = v_now::date + 1 and v_now::time >= '18:00' then
      if notify(r.senior_id, 'remind_tomorrow', '내일 일 있어요 · ' || to_char(r.start_time, 'HH24:MI'),
        r.store || ' · ' || r.task || case when r.contract_agreed_at is null then E'\n근로계약서 동의를 아직 안 하셨어요.' else '' end
          || E'\n못 가시면 지금 내 일정에서 취소해 주세요.',
        '/s/shifts', 'd1:' || r.id) then n := n + 1; end if;
    end if;
    if r.status = 'confirmed' and r.starts > v_now and r.starts <= v_now + interval '1 hour' then
      if notify(r.senior_id, 'remind_soon', '곧 출근이에요 · ' || to_char(r.start_time, 'HH24:MI'),
        r.store || ' · ' || r.task || E'\n도착하면 앱에서 출근 버튼을 눌러 주세요.', '/s/shifts', 'h1:' || r.id) then n := n + 1; end if;
    end if;
    if r.status = 'confirmed' and r.starts <= v_now - interval '10 minutes' and r.starts > v_now - interval '3 hours' then
      if notify(r.owner_id, 'late', coalesce(r.senior_name, '일손') || ' 님이 아직 출근 전이에요',
        to_char(r.start_time, 'HH24:MI') || ' 시작 · ' || r.task || E'\n전화해 보시고, 시작 30분이 지나도 안 오시면 결근으로 표시해 주세요.',
        '/o/today', 'late:' || r.id) then n := n + 1; end if;
    end if;
  end loop;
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
  delete from notifications where read_at is not null and created_at < now() - interval '90 days';
  return n;
end $$;

-- ───────── 권한 ─────────
revoke execute on function senior_penalty(uuid), job_starts_at(date, time), cancel_kind_for(timestamptz),
  notify_application(), run_reminders() from public, anon, authenticated;
grant execute on function senior_penalty(uuid), run_reminders() to service_role;
revoke execute on function my_penalty(), apply_job(uuid, text), cancel_application(uuid), mark_no_show(uuid),
  unconfirm_application(uuid), store_late_cancels(uuid), submit_report(text, text, uuid, text, text), my_reports(),
  admin_reports(), admin_set_report(uuid, text, text), admin_flags(), admin_user_strikes(uuid), admin_excuse(uuid),
  admin_suspend(uuid, int, text) from public, anon;
grant execute on function my_penalty(), apply_job(uuid, text), cancel_application(uuid), mark_no_show(uuid),
  unconfirm_application(uuid), store_late_cancels(uuid), submit_report(text, text, uuid, text, text), my_reports(),
  admin_reports(), admin_set_report(uuid, text, text), admin_flags(), admin_user_strikes(uuid), admin_excuse(uuid),
  admin_suspend(uuid, int, text) to authenticated;
