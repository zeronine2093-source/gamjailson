-- 0022 시험: 새 DB에 local-auth-stub.sql + migrations 를 넣은 뒤 단독 실행. 틀리면 오류로 멈춰요.
\set ON_ERROR_STOP 1
create table if not exists auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade);
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
insert into toss_accounts (user_key, user_id) values ('11', '00000000-0000-0000-0000-0000000000a1'), ('22', '00000000-0000-0000-0000-0000000000a2');
insert into auth.sessions (user_id) values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');

-- 로그인한 사람도 표를 못 읽고 함수를 못 불러요
set role authenticated;
do $$ begin
  begin perform 1 from toss_accounts; raise exception 'FAIL: 표가 보여요'; exception when insufficient_privilege then null; end;
  begin perform toss_unlink('22'); raise exception 'FAIL: 남의 연결을 끊었어요'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 토스 콜백(service_role): 그 사람만 로그아웃
set role service_role;
select toss_unlink('11');
select toss_unlink('999'); -- 모르는 번호는 조용히 넘어가요
reset role;
do $$ begin
  if exists (select 1 from auth.sessions where user_id = '00000000-0000-0000-0000-0000000000a1') then raise exception 'FAIL: 로그인이 남았어요'; end if;
  if not exists (select 1 from auth.sessions where user_id = '00000000-0000-0000-0000-0000000000a2') then raise exception 'FAIL: 다른 사람이 로그아웃됐어요'; end if;
  if (select unlinked_at from toss_accounts where user_key = '11') is null then raise exception 'FAIL: 끊은 시각이 없어요'; end if;
end $$;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
do $$ begin if exists (select 1 from toss_accounts where user_key = '11') then raise exception 'FAIL: 탈퇴해도 연결이 남았어요'; end if; end $$;
select '모두 통과' as result;
