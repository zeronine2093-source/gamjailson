-- 회원 탈퇴 시험 (security-attack.sql 다음에 실행)
\set ON_ERROR_STOP 0
\echo '=== W1. 일하는 분(b): 앞으로 할 근무가 있으면 탈퇴 (막혀야 함)'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false), set_config('request.jwt.claim.role','authenticated',false); set role authenticated;
select withdraw_account();
reset role;
\echo '--- 근무 정리 후 (관리자 권한으로 취소 처리)'
update applications set status = 'cancelled' where status in ('confirmed','checked_in','checked_out');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false); set role authenticated;
select withdraw_account();
reset role;
\echo '--- 결과: 로그인 계정 없음(0), 이름은 보관(일한 기록 있음), 전화번호 비움, 기록·정산 남음'
select count(*) as "b 로그인 계정 수(0)" from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select name, phone = '' as phone_cleared, withdrawn_at is not null as withdrawn, retain_until from profiles where id = '00000000-0000-0000-0000-00000000000b';
select count(*) as "b 신청 기록 수(남아야 함)" from applications where senior_id = '00000000-0000-0000-0000-00000000000b';
select district, wanted_tasks from seniors where id = '00000000-0000-0000-0000-00000000000b';
\echo '=== W2. 기록 없는 일하는 분(c) 탈퇴: 이름도 바로 지움'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false); set role authenticated;
select withdraw_account();
reset role;
select name from profiles where id = '00000000-0000-0000-0000-00000000000c';
\echo '=== W3. 동의 시각은 서버 시계 / 탈퇴 표시 직접 못 바꿈'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false); set role authenticated;
update profiles set terms_version = 'v1', terms_agreed_at = '2000-01-01', location_agreed_at = '2000-01-01', withdrawn_at = now() where id = auth.uid();
select terms_version, terms_agreed_at > now() - interval '1 minute' as "서버 시각", location_agreed_at > now() - interval '1 minute' as "위치 서버 시각", withdrawn_at is null as "탈퇴표시 안 됨" from profiles where id = auth.uid();
\echo '--- 남의 탈퇴 정리 함수 (막혀야 함)'
select purge_withdrawn();
reset role;
\echo '=== W4. 사장님(a) 탈퇴: 공고 마감, 기록 남음'
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); set role authenticated;
select withdraw_account();
reset role;
select count(*) filter (where status <> 'closed') as "안 닫힌 공고(0)", count(*) as "공고 수" from jobs;
select name, phone, retain_until is not null as retained from profiles where id = '00000000-0000-0000-0000-00000000000a';
\echo '--- 보관 기간 지나면 이름 지움'
select set_config('request.jwt.claim.sub','',false);
update profiles set retain_until = current_date - 1 where withdrawn_at is not null and retain_until is not null;
select purge_withdrawn() as "지운 수";
select id, name from profiles where withdrawn_at is not null order by id;
