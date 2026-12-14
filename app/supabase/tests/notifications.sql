-- 알림 시험 (새 DB: local-auth-stub.sql + 모든 migrations 다음에 단독 실행)
\set ON_ERROR_STOP 0
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
insert into profiles values ('00000000-0000-0000-0000-00000000000a','owner','김사장','010-1111-1111'),('00000000-0000-0000-0000-00000000000b','senior','박일손','010-2222-2222'),('00000000-0000-0000-0000-00000000000c','senior','최엿봄','010-3333-3333');
insert into seniors (id, age_band, district, disclosure_agreed_at) values ('00000000-0000-0000-0000-00000000000b','60대','대구 중구',now()),('00000000-0000-0000-0000-00000000000c','60대','대구 중구',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','감자식당','음식','대구',35.87,128.58,'123-45-67890');
-- 내일 09:00 공고, 40분 뒤 시작 공고, 20분 전에 시작한 공고
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values
 ('22222222-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','주방 보조', (now() at time zone 'Asia/Seoul')::date + 1, '09:00', '13:00', 2, 11000),
 ('22222222-0000-0000-0000-000000000002','11111111-0000-0000-0000-000000000001','설거지', ((now() at time zone 'Asia/Seoul') + interval '40 minutes')::date, ((now() at time zone 'Asia/Seoul') + interval '40 minutes')::time, '23:59', 2, 11000),
 ('22222222-0000-0000-0000-000000000003','11111111-0000-0000-0000-000000000001','서빙', ((now() at time zone 'Asia/Seoul') - interval '20 minutes')::date, ((now() at time zone 'Asia/Seoul') - interval '20 minutes')::time, '23:59', 2, 11000);

\echo '=== N1. 일하는 분(b)이 신청 → 사장님께 "새 지원자" (이름 없이)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false), set_config('request.jwt.claim.role','authenticated',false); set role authenticated;
select apply_job('22222222-0000-0000-0000-000000000001') is not null as applied;
reset role;
select kind, title, body, link from notifications where user_id = '00000000-0000-0000-0000-00000000000a';

\echo '=== N2. 사장님 확정 → 일하는 분께 "확정됐어요"'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
select confirm_application((select id from applications where job_id = '22222222-0000-0000-0000-000000000001'));
reset role;
select kind, title, body, link from notifications where user_id = '00000000-0000-0000-0000-00000000000b';

\echo '=== N3. 확정 취소 → "확정이 취소됐어요", 다시 확정'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
select unconfirm_application((select id from applications where job_id = '22222222-0000-0000-0000-000000000001'));
select confirm_application((select id from applications where job_id = '22222222-0000-0000-0000-000000000001'));
reset role;
select kind from notifications where user_id = '00000000-0000-0000-0000-00000000000b' order by created_at;

\echo '=== N4. 내 알림만 보여요: 다른 사람(c)은 0건, 직접 쓰기·알림 함수 호출은 막혀야 함'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false); set role authenticated;
select count(*) as "c가 보는 알림(0)" from notifications;
insert into notifications (user_id, kind, title) values ('00000000-0000-0000-0000-00000000000b','x','가짜');
select notify('00000000-0000-0000-0000-00000000000b','x','가짜','','');
select run_reminders();
update notifications set title = '가짜';
select mark_notifications_read();
select * from push_keys;
select * from push_subscriptions;
reset role;
select count(*) as "b 읽음 처리된 알림(0)" from notifications where user_id = '00000000-0000-0000-0000-00000000000b' and read_at is not null;

\echo '=== N5. 일하는 분(b) 읽음 표시 (돼야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false); set role authenticated;
select count(*) as "b가 보는 알림" from notifications;
select mark_notifications_read();
select count(*) filter (where read_at is null) as "안 읽음(0)" from notifications;
\echo '--- 휴대폰 알림 등록: 이상한 주소 막힘, https 주소 됨'
select save_push_subscription('http://evil', 'k', 'a');
select save_push_subscription('https://fcm.googleapis.com/fcm/send/abc', 'BKey', 'auth1');
reset role;
select user_id, endpoint from push_subscriptions;

\echo '=== N6. 리마인더 (서버 예약 작업): 40분 뒤 시작 → 1시간 전 알림, 20분 지났는데 출근 전 → 사장님 알림'
insert into applications (job_id, senior_id, status, contract_agreed_at) values
 ('22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c','confirmed',now()),
 ('22222222-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000c','confirmed',now());
select run_reminders() > 0 as ran;
select run_reminders() as "두 번째 실행 새 알림 수(0, 중복 없음)";
select user_id = '00000000-0000-0000-0000-00000000000c' as to_senior, kind, title from notifications where kind in ('remind_soon','late','remind_tomorrow') order by kind;

\echo '=== N7. 출근·퇴근·완료 알림'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false); set role authenticated;
update applications set status = 'checked_in' where job_id = '22222222-0000-0000-0000-000000000003';
reset role;
update applications set status = 'checked_in', check_in_at = now() where job_id = '22222222-0000-0000-0000-000000000003';
update applications set status = 'checked_out', check_out_at = now() where job_id = '22222222-0000-0000-0000-000000000003';
update applications set status = 'completed' where job_id = '22222222-0000-0000-0000-000000000003';
update applications set status = 'no_show' where job_id = '22222222-0000-0000-0000-000000000002';
select kind, title, link from notifications where kind in ('checked_in','checked_out','completed','no_show') order by created_at, kind;

\echo '=== N8. 공고 조건 바뀜 → 신청자에게 알림'
update jobs set hourly_wage = 12000 where id = '22222222-0000-0000-0000-000000000001';
select kind, title from notifications where kind = 'job_changed';
