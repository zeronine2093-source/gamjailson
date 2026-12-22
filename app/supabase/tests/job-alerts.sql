-- 새 일 알림(0024) 시험 (새 DB: local-auth-stub.sql + 모든 migrations 다음에 단독 실행). 마지막에 '모두 통과'가 나와야 해요
\set ON_ERROR_STOP 1
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c','d','e']) x;
insert into profiles (id, role, name, phone) values
 ('00000000-0000-0000-0000-00000000000a','owner','김사장','010-1111-1111'),('00000000-0000-0000-0000-00000000000b','senior','박일손','010-2222-2222'),
 ('00000000-0000-0000-0000-00000000000c','senior','최서울','010-3333-3333'),('00000000-0000-0000-0000-00000000000d','senior','이청소','010-4444-4444'),
 ('00000000-0000-0000-0000-00000000000e','senior','정안켬','010-5555-5555');
insert into seniors (id, age_band, district, wanted_tasks, disclosure_agreed_at) values
 ('00000000-0000-0000-0000-00000000000b','60대','대구 중구','{주방 보조,설거지}',now()),('00000000-0000-0000-0000-00000000000c','60대','서울 중구','{설거지}',now()),
 ('00000000-0000-0000-0000-00000000000d','60대','대구 중구','{청소·정리}',now()),('00000000-0000-0000-0000-00000000000e','60대','대구 중구','{설거지}',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','서문 국수집','음식','대구 중구 큰장로',35.87,128.58,'123-45-67890');
create temp view t as select ((now() at time zone 'Asia/Seoul')::date + time '10:00') at time zone 'Asia/Seoul' + interval '1 day' as d1;
create or replace function pg_temp.ok(p boolean, m text) returns void language plpgsql as $$ begin if p is not true then raise exception '실패: %', m; end if; raise notice '통과: %', m; end $$;
create or replace function pg_temp.as_user(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000' || x,false) $$;

-- 켜기: 본인만, 일하는 분만
do $$ declare x text; begin
  foreach x in array array['b','c','d'] loop
    perform pg_temp.as_user(x); set local role authenticated; perform set_job_alert(true); reset role;
  end loop;
end $$;
select pg_temp.as_user('a'); set role authenticated;
do $$ begin perform set_job_alert(true); raise exception 'x' using errcode = 'P0099'; exception when raise_exception then null; end $$;
do $$ begin perform run_job_alerts(); raise exception '실패: 회원이 예약 작업을 돌림'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from job_alerts; raise exception '실패: 표가 보임'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.ok((select count(*) from job_alerts) = 3, '켠 세 분만 기록');
select pg_temp.ok(run_job_alerts((select d1 from t)) = 0, '공고가 없으면 조용');

insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) select '22222222-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','설거지', (now() at time zone 'Asia/Seoul')::date + 2, '11:00', '14:00', 1, 11000;
update jobs set created_at = clock_timestamp();
select pg_temp.ok(run_job_alerts((select d1 - interval '3 hours' from t)) = 0, '아침 7시에는 안 보냄');
select pg_temp.ok(run_job_alerts((select d1 + interval '11 hours' from t)) = 0, '밤 9시에는 안 보냄');
select pg_temp.ok(run_job_alerts((select d1 from t)) = 1, '대구·관심 업무가 맞는 한 분만');
select pg_temp.ok((select count(*) = 1 and min(link) = '/s/jobs/22222222-0000-0000-0000-000000000001' from notifications where user_id::text like '%b' and kind = 'new_job'), '한 건이면 그 공고로');
select pg_temp.ok(run_job_alerts((select d1 from t)) = 0, '같은 날 두 번 안 보냄');
select pg_temp.ok(run_job_alerts((select d1 + interval '1 day' - interval '2 hours' from t)) = 0, '이미 알린 공고는 다음 날에도 안 보냄');
-- 단골 먼저 보기 중인 공고는 풀린 뒤에
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) select ('22222222-0000-0000-0000-00000000000' || g)::uuid,'11111111-0000-0000-0000-000000000001','주방 보조', (now() at time zone 'Asia/Seoul')::date + 5, '11:00', '14:00', 1, 11000 from generate_series(2, 3) g;
alter table jobs disable trigger user;
update jobs set created_at = (select d1 + interval '1 hour' from t), priority_until = (select d1 + interval '25 hours' from t) where task = '주방 보조';
alter table jobs enable trigger user;
select pg_temp.ok(run_job_alerts((select d1 + interval '1 day' from t)) = 0, '단골에게 먼저 보이는 동안은 안 보냄');
select pg_temp.ok(run_job_alerts((select d1 + interval '26 hours' from t)) = 1, '풀리면 보냄');
select pg_temp.ok((select link = '/s/jobs' and body like '%1건 더%' from notifications where kind = 'new_job' order by created_at desc, link limit 1), '여러 건이면 목록으로 묶음');
-- 도시 짐작: 화면(cityOf)과 같은 답
select pg_temp.ok(job_city('대구 중구 큰장로', null) = '대구' and job_city('수성구 범어동', null) = '대구' and job_city('마포구 망원동', null) = '서울' and job_city('중구 어딘가', null) is null
  and job_city('큰장로26길 45', (select id from markets where city = '대구' limit 1)) = '대구', '도시 짐작');
-- 반복 공고가 하루치 늘어나는 건 새 일이 아님
insert into job_series (id, store_id, task, weekdays, start_time, end_time, headcount, hourly_wage, until) select '33333333-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','설거지','{1,2,3,4,5,6,7}','11:00','14:00',1,11000,(now() at time zone 'Asia/Seoul')::date + 60;
insert into jobs (store_id, series_id, task, date, start_time, end_time, headcount, hourly_wage) select '11111111-0000-0000-0000-000000000001','33333333-0000-0000-0000-000000000001','설거지',(now() at time zone 'Asia/Seoul')::date + g,'11:00','14:00',1,11000 from generate_series(20, 21) g on conflict do nothing;
alter table jobs disable trigger user;
update jobs set created_at = (select d1 + interval '27 hours' from t) where series_id is not null;
update jobs set created_at = (select d1 + interval '49 hours' from t) where series_id is not null and date = (now() at time zone 'Asia/Seoul')::date + 21;
alter table jobs enable trigger user;
select pg_temp.ok(run_job_alerts((select d1 + interval '48 hours' from t)) = 1, '반복 공고도 처음엔 알림');
select pg_temp.ok(run_job_alerts((select d1 + interval '72 hours' from t)) = 0, '늘어난 하루치는 안 알림');
-- 끄기
select pg_temp.as_user('b'); set role authenticated; select set_job_alert(false); reset role; select pg_temp.ok(not my_job_alert(), '껐어요');
-- 탈퇴한 분이 있어도 멈추지 않음
update seniors set wanted_tasks = '{설거지}', district = '' where id::text like '%c';
update jobs set status = 'open';
select pg_temp.ok(run_job_alerts((select d1 + interval '4 days' from t)) = 0, '탈퇴한 분은 건너뜀');
\echo 모두 통과
