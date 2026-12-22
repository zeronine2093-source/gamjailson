\set ON_ERROR_STOP 0
-- 준비 (관리자 권한)
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-00000000000d');
insert into profiles values ('00000000-0000-0000-0000-00000000000a','owner','김사장','010-1111-1111'),('00000000-0000-0000-0000-00000000000b','senior','박일손','010-2222-2222'),('00000000-0000-0000-0000-00000000000c','senior','최공격','010-3333-3333');
insert into seniors (id, age_band, district, disclosure_agreed_at) values ('00000000-0000-0000-0000-00000000000b','60대','대구 중구',now()),('00000000-0000-0000-0000-00000000000c','60대','대구 중구',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','가게','음식','대구',35.87,128.58,'123-45-67890');
-- 오늘 지금 근무 중인 공고 / 내일 공고 / 지난 공고(완료)
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values
 ('22222222-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','주방', (now() at time zone 'Asia/Seoul')::date, ((now() at time zone 'Asia/Seoul') - interval '10 minutes')::time, '23:59', 3, 11000),
 ('22222222-0000-0000-0000-000000000002','11111111-0000-0000-0000-000000000001','주방', (now() at time zone 'Asia/Seoul')::date + 2, '09:00', '13:00', 3, 11000),
 ('22222222-0000-0000-0000-000000000003','11111111-0000-0000-0000-000000000001','주방', (now() at time zone 'Asia/Seoul')::date - 5, '09:00', '13:00', 1, 11000);
insert into applications (id, job_id, senior_id, status, check_in_at) values
 ('33333333-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','confirmed',null),
 ('33333333-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b','confirmed',null),
 ('33333333-0000-0000-0000-000000000003','22222222-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','completed', ((now() at time zone 'Asia/Seoul')::date - 5 + time '09:30') at time zone 'Asia/Seoul');
update applications set contract_agreed_at = now() where id in ('33333333-0000-0000-0000-000000000001','33333333-0000-0000-0000-000000000002');

\echo '=== 1. 새 가입자(d)가 관리자로 가입 시도 (막혀야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false), set_config('request.jwt.claim.role','authenticated',false); set role authenticated;
insert into profiles values ('00000000-0000-0000-0000-00000000000d','admin','나쁜','010-4444-5555');
\echo '--- 일반 가입은 됨'
insert into profiles values ('00000000-0000-0000-0000-00000000000d','senior','보통','010-4444-5555');
\echo '--- 가입 뒤 관리자로 바꾸기 (막혀야 함)'
update profiles set role='admin' where id = auth.uid();
\echo '--- upsert로 관리자 (막혀야 함)'
insert into profiles values ('00000000-0000-0000-0000-00000000000d','admin','나쁜','010-4444-5555') on conflict (id) do update set role = excluded.role;
select role as "d의 역할(senior여야 함)" from profiles where id = auth.uid();
\echo '--- 프로필 지우기 (막혀야 함)'
delete from profiles where id = auth.uid();
reset role;

\echo '=== 2. 공격자(c)가 남의 근무에 평가 쓰기 (막혀야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false); set role authenticated;
insert into reviews values ('33333333-0000-0000-0000-000000000003','senior','00000000-0000-0000-0000-00000000000c','bad');
select submit_review('33333333-0000-0000-0000-000000000003','bad');
reset role;
\echo '--- 일하는 분(b)이 완료된 근무 평가 (돼야 함) / 아직 출근 전 근무 평가 (막혀야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false); set role authenticated;
select submit_review('33333333-0000-0000-0000-000000000003','good');
select submit_review('33333333-0000-0000-0000-000000000002','good');
\echo '--- 일하는 분이 사장님 역할로 자기 평가 올리기 (막혀야 함)'
insert into reviews values ('33333333-0000-0000-0000-000000000003','owner','00000000-0000-0000-0000-00000000000b','good');
reset role;
\echo '--- 사장님(a) 평가 (돼야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
select submit_review('33333333-0000-0000-0000-000000000003','good');
reset role;
select from_role, rating from reviews order by 1;

\echo '=== 3. 사장님(a)이 요금제 plus로, QR 값 직접 바꾸기 (바뀌면 안 됨)'
select checkin_secret as old_secret from stores \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
update stores set plan='plus', checkin_secret='mine' where id='11111111-0000-0000-0000-000000000001';
select rotate_store_qr('11111111-0000-0000-0000-000000000001') is not null as "QR 새로 만들기 됨";
\echo '--- 공고 지우기 (막혀야 함)'
delete from jobs where id='22222222-0000-0000-0000-000000000003';
\echo '--- 채용 제안: 함께 일 안 한 분(c)께 (막혀야 함), 일한 분(b)께 (돼야 함), 스스로 수락 (막혀야 함)'
insert into hire_proposals (store_id, senior_id, monthly_wage) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c',2000000);
insert into hire_proposals (store_id, senior_id, monthly_wage) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b',2000000);
update hire_proposals set status='accepted';
reset role;
select plan as "plan(basic이어야)", checkin_secret <> :'old_secret' and checkin_secret <> 'mine' as "QR 바뀜(새 값)" from stores;
select count(*) as "남은 공고(3)" from jobs;
select status as "제안 상태(proposed)" from hire_proposals;

\echo '=== 4. 출근: 이틀 뒤 근무에 미리 출근 (막혀야 함) / 지금 근무에 가게 앞에서 (돼야 함) / 옛 QR (막혀야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false); set role authenticated;
select check_in('33333333-0000-0000-0000-000000000002', 35.87, 128.58);
select check_in('33333333-0000-0000-0000-000000000001', 35.87, 128.58, :'old_secret');
select check_in('33333333-0000-0000-0000-000000000001', 35.87, 128.58);
\echo '--- 신청 직접 넣기 (막혀야 함)'
insert into applications (job_id, senior_id) values ('22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b');
update applications set status='completed' where id='33333333-0000-0000-0000-000000000002';
reset role;
select status from applications where id='33333333-0000-0000-0000-000000000001';

\echo '=== 5. 지원: c가 내일 공고 (돼야 함), 지난 공고 (막혀야 함), 단골 먼저 공고 (막혀야 함)'
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage, priority_until) values ('22222222-0000-0000-0000-000000000004','11111111-0000-0000-0000-000000000001','주방', (now() at time zone 'Asia/Seoul')::date + 3, '09:00', '13:00', 3, 11000, now() + interval '2 hours');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false); set role authenticated;
select apply_job('22222222-0000-0000-0000-000000000002','안녕하세요') is not null as "지원됨";
select apply_job('22222222-0000-0000-0000-000000000003');
select apply_job('22222222-0000-0000-0000-000000000004');
reset role;
\echo '--- 단골(b)은 단골 먼저 공고 지원 (돼야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false); set role authenticated;
select apply_job('22222222-0000-0000-0000-000000000004') is not null as "단골 지원됨";
reset role;

\echo '=== 6. 확정 취소 기록, 11번째는 막힘'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
do $$ declare i int; a uuid; begin
  select id into a from applications where senior_id='00000000-0000-0000-0000-00000000000c';
  for i in 1..10 loop perform confirm_application(a); perform unconfirm_application(a); end loop;
end $$;
select confirm_application(id) from applications where senior_id='00000000-0000-0000-0000-00000000000c';
select unconfirm_application(id) from applications where senior_id='00000000-0000-0000-0000-00000000000c';
reset role;

\echo '=== 7. 로그인 안 한 사람(anon): 공고·가게 읽기, 함수 부르기 (막혀야 함)'
select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','anon',false); set role anon;
select count(*) from jobs;
select count(*) from stores;
select * from store_rating('11111111-0000-0000-0000-000000000001');
select ensure_series_jobs();
reset role;

\echo '=== 8. 지각 계산 (09:00 시작, 09:30 출근 → 지각 1)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false), set_config('request.jwt.claim.role','authenticated',false); set role authenticated;
select late from my_record();
reset role;
