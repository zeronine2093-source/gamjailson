-- 취소·노쇼 규칙 + 신고·문의 시험 (새 DB: local-auth-stub.sql + 모든 migrations 다음에 단독 실행)
\set ON_ERROR_STOP 0
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''
\set D '''00000000-0000-0000-0000-00000000000d'''
insert into auth.users values (:A),(:B),(:C),(:D);
insert into profiles values (:A,'owner','김사장','010-1111-1111'),(:B,'senior','박일손','010-2222-2222'),(:C,'senior','최엿봄','010-3333-3333'),(:D,'admin','운영자','010-0000-0000');
insert into seniors (id, age_band, district, disclosure_agreed_at) values (:B,'60대','대구 중구',now()),(:C,'60대','대구 중구',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values ('11111111-0000-0000-0000-000000000001',:A,'감자식당','음식','대구',35.87,128.58,'123-45-67890');
-- j1: 3일 뒤, j2: 10시간 뒤, j3: 1시간 뒤, j4: 20분 전 시작, j5: 40분 전 시작, j6: 5일 뒤
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage)
select ('22222222-0000-0000-0000-00000000000' || n)::uuid, '11111111-0000-0000-0000-000000000001', '일' || n,
       ((now() at time zone 'Asia/Seoul') + d)::date, ((now() at time zone 'Asia/Seoul') + d)::time, '23:59', 1, 11000
from (values (1, interval '3 days'), (2, interval '10 hours'), (3, interval '1 hour'), (4, interval '-20 minutes'), (5, interval '-40 minutes'), (6, interval '5 days')) v(n, d);
-- b: j1~j3 확정, c: j4·j5 확정
insert into applications (job_id, senior_id, status, contract_agreed_at) values
 ('22222222-0000-0000-0000-000000000001',:B,'confirmed',now()),('22222222-0000-0000-0000-000000000002',:B,'confirmed',now()),
 ('22222222-0000-0000-0000-000000000003',:B,'confirmed',now()),
 ('22222222-0000-0000-0000-000000000004',:C,'confirmed',now()),('22222222-0000-0000-0000-000000000005',:C,'confirmed',now());

\echo '=== C1. 일하는 분 취소: 3일 뒤 free, 10시간 뒤 late, 1시간 뒤 very_late'
select set_config('request.jwt.claim.sub',:B,false), set_config('request.jwt.claim.role','authenticated',false); set role authenticated;
select cancel_application(id) from applications where senior_id = :B order by job_id;
select * from my_penalty();
\echo '--- (막혀야 함) 남의 신청 취소'
select cancel_application((select id from applications where job_id = '22222222-0000-0000-0000-000000000004'));
reset role;
select kind, title from notifications where user_id = :A and kind = 'cancelled';

\echo '=== C2. 노쇼: 20분 전 시작은 막힘, 40분 전 시작은 됨'
select set_config('request.jwt.claim.sub',:A,false); set role authenticated;
select mark_no_show((select id from applications where job_id = '22222222-0000-0000-0000-000000000004'));
select mark_no_show((select id from applications where job_id = '22222222-0000-0000-0000-000000000005'));
reset role;
select status from applications where job_id in ('22222222-0000-0000-0000-000000000004','22222222-0000-0000-0000-000000000005') order by job_id;

\echo '=== C3. c: 노쇼 1번 + 20분 전 일도 노쇼로 → 2번이면 신청 막힘'
update applications set status = 'no_show' where job_id = '22222222-0000-0000-0000-000000000004';
select set_config('request.jwt.claim.sub',:C,false); set role authenticated;
select strikes, no_shows, blocked_until is not null as blocked from my_penalty();
select apply_job('22222222-0000-0000-0000-000000000006');
select no_show, attendance_pct from my_record();
reset role;

\echo '=== C4. 운영자가 1건 지우면 다시 신청 가능 + 알림'
select id as j4app from applications where job_id = '22222222-0000-0000-0000-000000000004' \gset
select set_config('request.jwt.claim.sub',:D,false); set role authenticated;
select kind, place, excused from admin_user_strikes(:C);
select admin_excuse(:'j4app');
select set_config('request.jwt.claim.sub',:C,false);
select strikes, blocked_until is null as free from my_penalty();
select apply_job('22222222-0000-0000-0000-000000000006') is not null as applied;
reset role;
select title from notifications where user_id = :C and kind = 'excused';

\echo '=== C5. 사장님 확정 취소: 5일 뒤 = free, 10시간 뒤 = late → 늦은 취소 1번'
update applications set status = 'confirmed' where job_id = '22222222-0000-0000-0000-000000000006';
insert into applications (job_id, senior_id, status) values ('22222222-0000-0000-0000-000000000002',:C,'confirmed');
select set_config('request.jwt.claim.sub',:A,false); set role authenticated;
select unconfirm_application(id) from applications where senior_id = :C and job_id in ('22222222-0000-0000-0000-000000000006','22222222-0000-0000-0000-000000000002');
select store_late_cancels('11111111-0000-0000-0000-000000000001') as "늦은 취소(1)";
reset role;

\echo '=== R1. 신고: 일하는 분 b가 근무(가게)를, 사장님이 일하는 분 c를, 일반 문의'
select set_config('request.jwt.claim.sub',:B,false); set role authenticated;
select submit_report('report','application',(select id from applications where job_id='22222222-0000-0000-0000-000000000001'),'임금을 안 줘요','돈을 못 받았어요') is not null as ok;
select submit_report('report','job','22222222-0000-0000-0000-000000000006','허위 공고 같아요','') is not null as ok;
select submit_report('inquiry','none',null,'쓰는 법 문의','어떻게 하나요') is not null as ok;
select kind, reason, status, target_label from my_reports();
\echo '--- (막혀야 함) 상관없는 근무 신고, 직접 읽기'
select submit_report('report','application',(select id from applications where job_id='22222222-0000-0000-0000-000000000005'),'기타','아무거나');
select * from reports;
select * from suspensions;
select * from admin_reports();
select admin_suspend(:A, 7, 'x');
select set_config('request.jwt.claim.sub',:A,false);
select submit_report('report','application',(select id from applications where job_id='22222222-0000-0000-0000-000000000005'),'연락 없이 안 왔어요','') is not null as ok;
\echo '--- (막혀야 함) 내 가게 신고'
select submit_report('report','store','11111111-0000-0000-0000-000000000001','기타','내 가게');
select target_label from my_reports();
reset role;
select count(*) as "운영자 새 신고 알림(4)" from notifications where user_id = :D and kind = 'report_new';

\echo '=== R2. 운영자: 신고함, 답변 → 신고한 분 알림'
select id as wagerep from reports where reason = '임금을 안 줘요' \gset
select set_config('request.jwt.claim.sub',:D,false); set role authenticated;
select kind, reporter_name, target_name, target_reports, reason from admin_reports();
select admin_set_report(:'wagerep','done','사장님께 확인했어요. 내일 입금된대요.');
select set_config('request.jwt.claim.sub',:B,false);
select status, reply from my_reports() where reason = '임금을 안 줘요';
reset role;
select title, body, link from notifications where user_id = :B and kind = 'report_reply';

\echo '=== R3. 신고 3건 → 표시, 이용 정지 → 사장님 공고 닫힘·새 공고 막힘, 일하는 분 신청 막힘'
insert into reports (reporter_id, reporter_role, kind, target_type, target_user_id, reason) values (:C,'senior','report','none',:A,'x'),(:C,'senior','report','none',:A,'y');
select set_config('request.jwt.claim.sub',:D,false); set role authenticated;
select name, role, reports, strikes from admin_flags();
select admin_suspend(:A, 7, '신고 누적');
select admin_suspend(:C, 3, '시험');
select name, suspended_until is not null as suspended from admin_flags();
select set_config('request.jwt.claim.sub',:A,false);
insert into jobs (store_id, task, date, start_time, end_time, headcount, hourly_wage) values ('11111111-0000-0000-0000-000000000001','새 일', current_date + 2, '09:00','12:00',1,11000);
select set_config('request.jwt.claim.sub',:C,false);
select apply_job('22222222-0000-0000-0000-000000000001');
reset role;
select count(*) as "모집 중 공고(0)" from jobs where status = 'open' and date >= current_date;
select set_config('request.jwt.claim.sub',:D,false); set role authenticated;
select admin_suspend(:C, 0);
reset role;
select count(*) as "정지(1)" from suspensions;
