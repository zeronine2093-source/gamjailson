-- 0024 새 일 알림: 일하는 분이 켜 두면, 사는 도시에 관심 있는 일이 올라왔을 때 알려 줘요
-- 원칙
--  1) 본인이 직접 켠 분께만 (기본은 꺼짐). 언제든 끌 수 있어요.
--  2) 하루에 한 번, 아침 8시~밤 9시에만. 여러 건이면 한 번에 묶어요.
--  3) 앱은 이 파일이 적용되기 전에는 켜기 버튼을 보여 주지 않아요.

create table if not exists job_alerts (
  senior_id uuid primary key references seniors on delete cascade,
  since timestamptz not null default now(),   -- 이 뒤에 올라온 공고만 알려요
  last_day date                               -- 마지막으로 알린 날 (한국 날짜)
);
alter table job_alerts enable row level security; -- 정책 없음: 아래 함수로만
revoke all on job_alerts from anon, authenticated;
grant all on job_alerts to service_role;

create or replace function my_job_alert() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from job_alerts where senior_id = auth.uid()) $$;

create or replace function set_job_alert(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from seniors where id = auth.uid()) then raise exception '일하는 분만 새 일 알림을 켤 수 있어요'; end if;
  if coalesce(p_on, false) then
    insert into job_alerts (senior_id) values (auth.uid()) on conflict (senior_id) do nothing;
  else
    delete from job_alerts where senior_id = auth.uid();
  end if;
  return coalesce(p_on, false);
end $$;

-- 업무 이름을 종류로 묶어요. src/components/ui.tsx 의 taskKind 와 같은 규칙이에요
create or replace function task_kind(p_task text) returns text
language sql immutable as $$
  select case
    when p_task ~ '설거지' then 'dish'
    when p_task ~ '주방|재료|급식' then 'kitchen'
    when p_task ~ '서빙|홀' then 'serve'
    when p_task ~ '매장|진열|포장|판매' then 'shop'
    when p_task ~ '운반|상하차|물류|배달' then 'carry'
    when p_task ~ '현장|인테리어|시공|공사' then 'build'
    when p_task ~ '청소|정리' then 'clean'
    else 'other' end $$;

-- 공고 주소가 어느 도시인지. src/domain/region.ts 의 cityOf 와 같은 순서예요: 적힌 시 이름, 시장, 한 도시에만 있는 구 이름
create or replace function job_city(p_address text, p_market text) returns text
language sql stable set search_path = public as $$
  select coalesce(
    substring(btrim(p_address) from '^(서울|대구)'),
    (select city from markets where id = p_market),
    case when split_part(btrim(p_address), ' ', 1) in ('동구', '서구', '남구', '북구', '수성구', '달서구', '달성군', '군위군') then '대구'
         when split_part(btrim(p_address), ' ', 1) in ('강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구', '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구', '용산구', '은평구', '종로구', '중랑구') then '서울' end) $$;

-- p_now 는 시험용이에요. 예약 작업은 값을 주지 않고 불러요
create or replace function run_job_alerts(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_kst timestamp := p_now at time zone 'Asia/Seoul'; v_more text; n int := 0;
begin
  if v_kst::time < '08:00' or v_kst::time >= '21:00' then return 0; end if;
  for r in
    select al.senior_id, x.*
      from job_alerts al
      join seniors sn on sn.id = al.senior_id and sn.district <> ''            -- 탈퇴한 분은 비어 있어요
      join auth.users u on u.id = al.senior_id
      join lateral (
        select j.id, j.task, j.date, j.start_time, j.end_time, j.hourly_wage, s.name as store, count(*) over () as cnt
          from jobs j join stores s on s.id = j.store_id
         where j.status = 'open'
           and (j.date + j.start_time) > v_kst + interval '1 hour'             -- 신청하고 갈 시간은 있게
           and greatest(j.created_at, coalesce(j.priority_until, j.created_at)) > al.since
           and coalesce(j.priority_until, p_now) <= p_now                      -- 단골에게 먼저 보이는 동안은 빼요
           -- 다른 도시 공고는 빼요. 도시를 알 수 없는 주소는 화면과 똑같이 어디서나 보여요
           and coalesce(job_city(coalesce(j.work_address, s.address), case when j.work_address is null then s.market_id end), left(sn.district, 2)) = left(sn.district, 2)
           -- 매주 반복 공고가 날마다 한 칸씩 늘어나는 건 새 일이 아니에요
           and not exists (select 1 from jobs p where p.series_id = j.series_id and p.created_at <= al.since)
           and not store_suspended(j.store_id)
           and (sn.wanted_tasks = '{}' or task_kind(j.task) in (select task_kind(t) from unnest(sn.wanted_tasks) t))
           and not exists (select 1 from applications a where a.job_id = j.id and a.senior_id = al.senior_id)
         order by j.date, j.start_time
         limit 1
      ) x on true
     where al.last_day is distinct from v_kst::date
       and (select blocked_until from senior_penalty(al.senior_id)) is null         -- 지금 신청할 수 없는 분께는 안 보내요
       and not exists (select 1 from suspensions sp where sp.user_id = al.senior_id and sp.until > p_now)
  loop
    v_more := case when r.cnt > 1 then E'\n새로 올라온 일이 ' || (r.cnt - 1) || '건 더 있어요.' else '' end;
    if notify(r.senior_id, 'new_job', '새 일이 올라왔어요 · ' || r.task,
      r.store || ' · ' || k_when(r.date, r.start_time) || ' ~ ' || to_char(r.end_time, 'HH24:MI') || ' · 시급 ' || to_char(r.hourly_wage, 'FM999,999') || '원' || v_more,
      case when r.cnt > 1 then '/s/jobs' else '/s/jobs/' || r.id end, 'newjob:' || r.senior_id || ':' || v_kst::date) then n := n + 1; end if;
    update job_alerts set last_day = v_kst::date, since = p_now where senior_id = r.senior_id;
  end loop;
  return n;
end $$;

revoke all on function my_job_alert(), set_job_alert(boolean), task_kind(text), job_city(text, text), run_job_alerts(timestamptz) from public, anon, authenticated;
grant execute on function my_job_alert(), set_job_alert(boolean) to authenticated;
grant execute on function run_job_alerts(timestamptz) to service_role;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'gamjailson-job-alerts';
  perform cron.schedule('gamjailson-job-alerts', '*/10 * * * *', 'select public.run_job_alerts()');
exception when others then raise notice 'pg_cron 없음: 새 일 알림 예약은 건너뜀 (%)', sqlerrm;
end $$;
