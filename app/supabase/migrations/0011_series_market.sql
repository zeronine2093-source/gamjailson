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
