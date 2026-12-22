-- 0023 시험 (새 DB: local-auth-stub.sql + 모든 migrations 다음에 단독 실행). 하나라도 틀리면 오류로 멈춰요.
\set ON_ERROR_STOP 1
\set VERBOSITY terse
create function pg_temp.login(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
create function pg_temp.blocked(p_name text, p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_like || '%' then raise notice '통과: %', p_name; return; end if;
    raise exception '실패: % (다른 오류: %)', p_name, sqlerrm;
  end;
  raise exception '실패: % (막히지 않았어요)', p_name;
end $$;
create function pg_temp.ok(p_name text, p_true boolean) returns void language plpgsql as $$
begin if p_true is not true then raise exception '실패: %', p_name; end if; raise notice '통과: %', p_name; end $$;
grant execute on function pg_temp.login(text), pg_temp.blocked(text, text, text), pg_temp.ok(text, boolean) to authenticated;

insert into auth.users select ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c','d']) x;
insert into profiles (id, role, name, phone) values
 ('00000000-0000-0000-0000-00000000000a','owner','김사장','010-1111-1111'),('00000000-0000-0000-0000-00000000000b','senior','박일손','010-2222-2222'),
 ('00000000-0000-0000-0000-00000000000c','senior','최일손','010-3333-3333'),('00000000-0000-0000-0000-00000000000d','admin','운영자','010-0000-0000');
insert into seniors (id, age_band, district, disclosure_agreed_at) values ('00000000-0000-0000-0000-00000000000b','60대','대구 중구',now()),('00000000-0000-0000-0000-00000000000c','60대','대구 중구',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values
 ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','서문식당','음식','대구 중구',35.87,128.58,'123-45-67890');
update stores set biz_status = 'verified';
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage)
select ('22222222-0000-0000-0000-00000000000' || n)::uuid, '11111111-0000-0000-0000-000000000001', '일' || n, (now() at time zone 'Asia/Seoul')::date + 3, '10:00', '14:00', 2, 11000
from generate_series(1, 3) n;
insert into applications (id, job_id, senior_id, status) values
 ('33333333-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','applied'),
 ('33333333-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b','confirmed'),
 ('33333333-0000-0000-0000-000000000003','22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c','applied');
set role authenticated;

select pg_temp.login('a');
update jobs set status = 'closed' where id = '22222222-0000-0000-0000-000000000001';
select pg_temp.ok('사장님이 확정 없는 공고를 내림', (select status = 'closed' from jobs where id = '22222222-0000-0000-0000-000000000001'));
select pg_temp.blocked('확정한 분이 있으면 못 내림', $$update jobs set status = 'closed' where id = '22222222-0000-0000-0000-000000000002'$$, '확정한 분이 있어요');
select pg_temp.blocked('확정 근무가 남으면 위치 못 바꿈', $$update stores set lat = 37.5 where owner_id = auth.uid()$$, '위치를 바꿀 수 없어요');
select pg_temp.blocked('사장님은 운영자 함수 못 씀', $$select admin_close_job('22222222-0000-0000-0000-000000000002', 'x')$$, 'not allowed');
select pg_temp.ok('사장님에겐 운영자 목록이 비어 있음', (select count(*) = 0 from admin_jobs()));

select pg_temp.login('b');
select pg_temp.ok('신청한 분께 알림', (select count(*) = 1 from notifications where kind = 'job_closed'));
select agree_contract('33333333-0000-0000-0000-000000000002');
select agree_contract('33333333-0000-0000-0000-000000000002');
select pg_temp.blocked('남의 계약에는 동의 못 함', $$select agree_contract('33333333-0000-0000-0000-000000000003')$$, '확정된 일만');
select pg_temp.blocked('계약서 원본은 직접 못 고침', $$update applications set contract_snapshot = '{}' where id = '33333333-0000-0000-0000-000000000002'$$, 'permission denied');

select pg_temp.login('a');
update stores set name = '다른 이름' where owner_id = auth.uid();
select pg_temp.ok('이름을 바꾸면 다시 확인', (select biz_status = 'pending' from stores));
select pg_temp.ok('계약서에는 동의한 때의 가게와 이름', (select contract_snapshot->>'store' = '서문식당' and contract_snapshot->>'worker' = '박일손' and contract_snapshot->>'start' = '10:00' from applications where id = '33333333-0000-0000-0000-000000000002'));

select pg_temp.login('d');
select pg_temp.ok('운영자 공고 목록', (select count(*) = 2 from admin_jobs()));
select pg_temp.blocked('이유 없이 못 내림', $$select admin_close_job('22222222-0000-0000-0000-000000000002', ' ')$$, '이유를');
select admin_close_job('22222222-0000-0000-0000-000000000002', '거짓 조건');

select pg_temp.login('b');
select pg_temp.ok('확정된 분은 기록 없이 취소되고 알림', (select status = 'cancelled' and cancel_kind = 'free' from applications where id = '33333333-0000-0000-0000-000000000002') and (select count(*) = 2 from notifications where kind = 'job_closed'));
select pg_temp.login('c');
select pg_temp.ok('기다리던 분께 알림', (select count(*) = 1 from notifications where kind = 'job_closed'));
select pg_temp.login('a');
select pg_temp.ok('사장님께 이유', (select count(*) = 1 from notifications where kind = 'job_closed' and body like '%거짓 조건%'));
update jobs set status = 'open', taken_down_at = null where id = '22222222-0000-0000-0000-000000000002';
select pg_temp.ok('운영자가 내린 공고는 사장님이 다시 못 엶', (select status = 'closed' and taken_down_at is not null from jobs where id = '22222222-0000-0000-0000-000000000002'));
update jobs set status = 'open' where id = '22222222-0000-0000-0000-000000000001';
select pg_temp.ok('스스로 내린 공고는 다시 열 수 있음', (select status = 'open' from jobs where id = '22222222-0000-0000-0000-000000000001'));

select pg_temp.blocked('수식으로 시작하는 가게 이름', $$update stores set name = '=HYPERLINK("x")' where owner_id = auth.uid()$$, '가게 이름');
select pg_temp.blocked('나라 밖 좌표', $$update stores set lat = 0, lng = 0 where owner_id = auth.uid()$$, '위치');
update stores set address = '대구 중구 새 주소', lat = 35.9 where owner_id = auth.uid();
select pg_temp.ok('확정 근무가 없으면 위치를 바꿈', (select lat = 35.9 from stores));
update jobs set work_address = '현장', work_lat = 35.8, work_lng = 128.5 where id = '22222222-0000-0000-0000-000000000003';
select pg_temp.login('b');
select pg_temp.blocked('수식으로 시작하는 이름', $$update profiles set name = '=1+1' where id = auth.uid()$$, '성함');
select pg_temp.blocked('전화번호 아닌 글자', $$update profiles set phone = 'http://x' where id = auth.uid()$$, '휴대폰');
select pg_temp.blocked('너무 긴 경력', $$update seniors set experience = repeat('가', 101) where id = auth.uid()$$, '너무 길게');
update profiles set name = '박새이름', phone = '010-9999-9999' where id = auth.uid();
select pg_temp.ok('제대로 적으면 바뀜', (select name = '박새이름' from profiles));
reset role;
insert into applications (id, job_id, senior_id, status) values ('33333333-0000-0000-0000-000000000009','22222222-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','confirmed');
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values ('22222222-0000-0000-0000-000000000009','11111111-0000-0000-0000-000000000001','끝난 일',(now() at time zone 'Asia/Seoul')::date - 1,'10:00','14:00',1,11000);
insert into applications (job_id, senior_id, status) values ('22222222-0000-0000-0000-000000000009','00000000-0000-0000-0000-00000000000b','completed');
set role authenticated;
select pg_temp.login('a');
update jobs set work_lng = 128.9 where id = '22222222-0000-0000-0000-000000000003';
select pg_temp.ok('현장 좌표만 옮겨도 다시 확인', (select job_changed_at is not null from applications where id = '33333333-0000-0000-0000-000000000009'));
insert into hire_proposals (store_id, senior_id, monthly_wage) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b',1000000);
select pg_temp.blocked('같은 분께 제안 두 번', $$insert into hire_proposals (store_id, senior_id, monthly_wage) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b',1000000)$$, '이미 제안');
select pg_temp.login('b');
select respond_hire_proposal((select id from hire_proposals), true);
select pg_temp.login('a');
select pg_temp.ok('채용 답을 사장님께 알림', (select count(*) = 1 from notifications where kind = 'hire_answer' and title like '%좋다고%'));
reset role;
-- 매주 반복 공고: 하나를 내리면 반복이 꺼지고 다른 날짜도 내려가며, 떼어 내도 다시 생기지 않아요
insert into job_series (id, store_id, task, weekdays, start_time, end_time, headcount, hourly_wage, until)
values ('44444444-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','반복',array[1,2,3,4,5,6,7],'10:00','14:00',1,11000,(now() at time zone 'Asia/Seoul')::date + 5);
insert into jobs (id, store_id, series_id, task, date, start_time, end_time, headcount, hourly_wage)
select ('55555555-0000-0000-0000-00000000000' || n)::uuid, '11111111-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001', '반복', (now() at time zone 'Asia/Seoul')::date + n, '10:00', '14:00', 1, 11000 from generate_series(2, 3) n;
insert into applications (id, job_id, senior_id, status) values ('33333333-0000-0000-0000-00000000000a','55555555-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000c','confirmed');
set role authenticated;
select pg_temp.login('c');
select agree_contract('33333333-0000-0000-0000-00000000000a');
select pg_temp.login('d');
select admin_close_job('55555555-0000-0000-0000-000000000002', '거짓 반복');
reset role;
select pg_temp.ok('반복 공고가 모두 내려감', (select count(*) = 0 from jobs where series_id is not null and status <> 'closed') and (select not active from job_series));
select pg_temp.ok('사장님께 못 온다는 알림은 안 감', (select count(*) = 0 from notifications where kind = 'cancelled'));
set role authenticated;
select pg_temp.login('a');
update jobs set series_id = null where id = '55555555-0000-0000-0000-000000000002';
select pg_temp.ok('내린 공고는 반복에서 못 떼어 냄', (select series_id is not null from jobs where id = '55555555-0000-0000-0000-000000000002'));
select pg_temp.login('c');
select pg_temp.blocked('남의 가게 제안은 있는지 알려 주지 않음', $$insert into hire_proposals (store_id, senior_id, monthly_wage) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b',1000000)$$, 'row-level security');
select withdraw_account();
reset role;
select pg_temp.ok('근무 없이 탈퇴하면 계약서 이름도 지움', (select contract_snapshot is null from applications where id = '33333333-0000-0000-0000-00000000000a'));
select set_config('request.jwt.claim.sub', '', false);
-- 같은 시간에 두 곳 확정 막기, 위치 없는 가게는 QR 로만 출근
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values
 ('66666666-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','오전',(now() at time zone 'Asia/Seoul')::date + 9,'10:00','14:00',2,11000),
 ('66666666-0000-0000-0000-000000000002','11111111-0000-0000-0000-000000000001','겹침',(now() at time zone 'Asia/Seoul')::date + 9,'13:00','15:00',2,11000),
 ('66666666-0000-0000-0000-000000000003','11111111-0000-0000-0000-000000000001','이어서',(now() at time zone 'Asia/Seoul')::date + 9,'14:00','15:00',2,11000);
insert into applications (id, job_id, senior_id, status) select ('77777777-0000-0000-0000-00000000000' || n)::uuid, ('66666666-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-00000000000b', 'applied' from generate_series(1, 3) n;
set role authenticated;
select pg_temp.login('a');
select confirm_application('77777777-0000-0000-0000-000000000001');
select pg_temp.blocked('겹치는 시간은 확정 못 함', $$select confirm_application('77777777-0000-0000-0000-000000000002')$$, '다른 일이 확정된');
select confirm_application('77777777-0000-0000-0000-000000000003');
select pg_temp.ok('이어지는 시간은 확정됨', (select status = 'confirmed' from applications where id = '77777777-0000-0000-0000-000000000003'));
reset role;
select set_config('request.jwt.claim.sub', '', false);
update stores set lat = null, lng = null;
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values ('66666666-0000-0000-0000-000000000009','11111111-0000-0000-0000-000000000001','지금',(now() at time zone 'Asia/Seoul')::date,'00:00','23:59',2,11000);
insert into applications (id, job_id, senior_id, status, contract_agreed_at) values ('77777777-0000-0000-0000-000000000009','66666666-0000-0000-0000-000000000009','00000000-0000-0000-0000-00000000000b','confirmed',now());
set role authenticated;
select pg_temp.login('b');
select pg_temp.blocked('위치 없는 가게는 위치로 출근 못 함', $$select check_in('77777777-0000-0000-0000-000000000009', 35.87, 128.58)$$, 'QR');
select pg_temp.login('a');
update stores set lat = 35.87, lng = 128.58 where owner_id = auth.uid();
select pg_temp.ok('확정 근무가 있어도 첫 위치는 저장됨', (select lat = 35.87 from stores));
select pg_temp.blocked('끝나기 전에는 일했다고 기록 못 함', $$select mark_attended('77777777-0000-0000-0000-000000000001')$$, '끝난 뒤에');
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values ('66666666-0000-0000-0000-000000000008','11111111-0000-0000-0000-000000000001','어제',(now() at time zone 'Asia/Seoul')::date - 1,'10:00','14:00',2,11000);
insert into applications (id, job_id, senior_id, status) values ('77777777-0000-0000-0000-000000000008','66666666-0000-0000-0000-000000000008','00000000-0000-0000-0000-00000000000b','confirmed');
set role authenticated;
select pg_temp.login('b');
select pg_temp.blocked('일하는 분이 스스로 기록 못 함', $$select mark_attended('77777777-0000-0000-0000-000000000008')$$, 'not allowed');
select pg_temp.login('a');
select mark_attended('77777777-0000-0000-0000-000000000008');
select complete_application('77777777-0000-0000-0000-000000000008');
select pg_temp.ok('출근을 못 눌러도 일한 기록이 남음', (select status = 'completed' and check_out_at - check_in_at = interval '4 hours' from applications where id = '77777777-0000-0000-0000-000000000008'));
select pg_temp.ok('최근 근무는 연락처가 보임', (select phone is not null from applicants_for_job('66666666-0000-0000-0000-000000000008')));
reset role;
select set_config('request.jwt.claim.sub', '', false);
alter table jobs disable trigger user;
update jobs set date = (now() at time zone 'Asia/Seoul')::date - 8 where id = '66666666-0000-0000-0000-000000000008';
alter table jobs enable trigger user;
delete from hire_proposals;
set role authenticated;
select pg_temp.login('a');
select pg_temp.ok('일주일이 지나면 연락처를 가림', (select phone is null from applicants_for_job('66666666-0000-0000-0000-000000000008')));
reset role;
\echo 모두 통과
