-- 0021 점검 수정 시험 (새 DB: local-auth-stub.sql + 모든 migrations 다음에 단독 실행). 하나라도 틀리면 오류로 멈춰요.
\set ON_ERROR_STOP 1
\set VERBOSITY terse
create function pg_temp.login(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
-- p_sql 이 p_like 문구로 막혀야 해요
create function pg_temp.blocked(p_name text, p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_like || '%' then raise notice '통과: %', p_name; return; end if;
    raise exception '실패: % (다른 오류: %)', p_name, sqlerrm;
  end;
  raise exception '실패: % (막히지 않았어요)', p_name;
end $$;
create function pg_temp.ok(p_name text, p_true boolean) returns void language plpgsql as $$
begin if p_true is not true then raise exception '실패: %', p_name; end if; raise notice '통과: %', p_name; end $$;

grant execute on function pg_temp.login(text), pg_temp.blocked(text, text, text), pg_temp.ok(text, boolean) to authenticated;

insert into auth.users select ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c','d','e']) x;
insert into profiles (id, role, name, phone) values
 ('00000000-0000-0000-0000-00000000000a','owner','김사장','010-1111-1111'),('00000000-0000-0000-0000-00000000000b','senior','박일손','010-2222-2222'),
 ('00000000-0000-0000-0000-00000000000c','senior','최일손','010-3333-3333'),('00000000-0000-0000-0000-00000000000d','admin','운영자','010-0000-0000'),
 ('00000000-0000-0000-0000-00000000000e','owner','이사장','010-4444-4444');
insert into seniors (id, age_band, district, disclosure_agreed_at) values ('00000000-0000-0000-0000-00000000000b','60대','대구 중구',now()),('00000000-0000-0000-0000-00000000000c','60대','대구 중구',now());
insert into stores (id, owner_id, name, category, address, lat, lng, biz_no) values
 ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','감자식당','음식','대구',35.87,128.58,'123-45-67890'),
 ('11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000e','옆가게','음식','대구',35.87,128.58,'123-45-67891');
-- 1: 10시간 뒤 확정, 2: 5일 뒤 신청, 3: 5일 뒤 취소된 신청, 4: 5일 뒤 신청(정지 시험)
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage)
select ('22222222-0000-0000-0000-00000000000' || n)::uuid, '11111111-0000-0000-0000-000000000001', '일' || n,
       ((now() at time zone 'Asia/Seoul') + d)::date, '00:00'::time + ((now() at time zone 'Asia/Seoul') + d - date_trunc('day', (now() at time zone 'Asia/Seoul') + d)), '23:59:59', 1, 11000
from (values (1, interval '10 hours'), (2, interval '5 days'), (3, interval '5 days'), (4, interval '5 days')) v(n, d);
insert into applications (id, job_id, senior_id, status) values
 ('33333333-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','confirmed'),
 ('33333333-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b','applied'),
 ('33333333-0000-0000-0000-000000000003','22222222-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','cancelled'),
 ('33333333-0000-0000-0000-000000000004','22222222-0000-0000-0000-000000000004','00000000-0000-0000-0000-00000000000b','applied');

set role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select pg_temp.blocked('공고를 지난 날짜로 옮기기', $$update jobs set date = date - 7 where id = '22222222-0000-0000-0000-000000000002'$$, '이미 지난 날짜');
select pg_temp.blocked('취소된 신청 확정', $$select confirm_application('33333333-0000-0000-0000-000000000003')$$, '취소됐거나');
select pg_temp.ok('취소된 신청을 확정해도 공고는 모집 중', (select status = 'open' from jobs where id = '22222222-0000-0000-0000-000000000003'));
update jobs set date = date + 30 where id = '22222222-0000-0000-0000-000000000001';
select pg_temp.blocked('조건 변경에 동의 전인 분 노쇼', $$select mark_no_show('33333333-0000-0000-0000-000000000001')$$, '동의하지 않은');
select unconfirm_application('33333333-0000-0000-0000-000000000001');
reset role;
select pg_temp.ok('날짜를 미룬 뒤 취소해도 늦은 취소로 기록', (select kind = 'late' from unconfirm_log where application_id = '33333333-0000-0000-0000-000000000001'));

-- 정상 확정, 동의 후에는 새 시작 시각 기준
set role authenticated;
select confirm_application('33333333-0000-0000-0000-000000000002');
update jobs set date = date + 1 where id = '22222222-0000-0000-0000-000000000002';
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select ack_job_change('33333333-0000-0000-0000-000000000002');
select pg_temp.blocked('출근 안 한 근무 퇴근', $$select check_out('33333333-0000-0000-0000-000000000002')$$, '출근한 근무만');
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select pg_temp.blocked('출근 안 한 근무 마무리', $$select complete_application('33333333-0000-0000-0000-000000000002')$$, '출근한 근무만');
reset role;
select pg_temp.ok('출근 안 한 근무는 정산 기록 없음', (select count(*) = 0 from settlements));

-- 출근 → 퇴근 → 마무리 (두 번 눌러도 괜찮음)
update applications set contract_agreed_at = now(), status = 'checked_in', check_in_at = now() where id = '33333333-0000-0000-0000-000000000002';
set role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select check_out('33333333-0000-0000-0000-000000000002'); select check_out('33333333-0000-0000-0000-000000000002');
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select complete_application('33333333-0000-0000-0000-000000000002'); select complete_application('33333333-0000-0000-0000-000000000002');
reset role;
select pg_temp.ok('마무리하면 정산 기록 1건', (select count(*) = 1 from settlements));

-- 반복 공고
insert into job_series (id, store_id, task, weekdays, start_time, end_time, headcount, hourly_wage, until)
values ('44444444-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000002','설거지','{1,2,3,4,5,6,7}','09:00','12:00',1,11000,current_date + 60);
set role authenticated;
select pg_temp.blocked('남의 반복 공고 번호로 올리기', $$insert into jobs (store_id, series_id, task, date, start_time, end_time, headcount, hourly_wage) values ('11111111-0000-0000-0000-000000000001','44444444-0000-0000-0000-000000000001','x',current_date + 3,'09:00','12:00',1,11000)$$, '우리 가게의 반복');
select pg_temp.ok('반복 공고 채우기', ensure_series_jobs() >= 27);
select pg_temp.ok('다시 불러도 두 벌이 안 됨', ensure_series_jobs() = 0);

-- 이용 정지
select pg_temp.login('00000000-0000-0000-0000-00000000000d');
select admin_suspend('00000000-0000-0000-0000-00000000000a', 7, '시험');
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select pg_temp.blocked('정지된 사장님이 공고 다시 열기', $$update jobs set status = 'open' where id = '22222222-0000-0000-0000-000000000004'$$, '잠시 멈췄어요');
select pg_temp.blocked('정지된 사장님이 확정', $$select confirm_application('33333333-0000-0000-0000-000000000004')$$, '잠시 멈췄어요');

-- 탈퇴한 계정
select pg_temp.login('00000000-0000-0000-0000-00000000000c');
select withdraw_account();
select pg_temp.blocked('탈퇴한 계정으로 신청', $$select apply_job((select id from jobs where status = 'open' and store_id = '11111111-0000-0000-0000-000000000002' and date > current_date + 1 limit 1))$$, '탈퇴한 계정');
select pg_temp.blocked('탈퇴한 계정이 이름 다시 쓰기', $$update profiles set phone = '010-9999-9999' where id = '00000000-0000-0000-0000-00000000000c'$$, '탈퇴한 계정');
reset role;
select pg_temp.ok('로그인 안 한 사람은 새 함수도 못 부름', not has_function_privilege('anon', 'mark_notifications_read(uuid[])', 'execute') and not has_function_privilege('authenticated', 'store_suspended(uuid)', 'execute'));
\echo '모두 통과'
