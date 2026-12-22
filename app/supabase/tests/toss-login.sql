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

-- a1: 끝나지 않은 근무가 있는 사장님, a2: 근무 없는 일하는 분, a3: 연결을 끊지 않은 분
insert into auth.users values ('00000000-0000-0000-0000-0000000000a3');
insert into toss_accounts (user_key, user_id) values ('33', '00000000-0000-0000-0000-0000000000a3');
set session_replication_role = replica; -- 시험 자료만 넣기 (공고·신청 규칙은 다른 시험에서 봐요)
insert into profiles (id, role, name, phone) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner', '사장', '010-1111-1111'),
  ('00000000-0000-0000-0000-0000000000a2', 'senior', '일손', '010-2222-2222'),
  ('00000000-0000-0000-0000-0000000000a3', 'senior', '다른분', '010-3333-3333');
insert into seniors (id, age_band, district, disclosure_agreed_at) values ('00000000-0000-0000-0000-0000000000a2', '60대', '대구 중구', now()), ('00000000-0000-0000-0000-0000000000a3', '60대', '대구 중구', now());
insert into stores (id, owner_id, name, category, address, biz_no, lat, lng) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '가게', '한식', '대구', '1', 35.8, 128.5);
insert into jobs (id, store_id, task, date, start_time, end_time, headcount, hourly_wage) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '설거지', current_date + 2, '10:00', '14:00', 1, 12000);
insert into applications (id, job_id, senior_id, status) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a3', 'confirmed');
insert into applications (id, job_id, senior_id, status) values ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'applied');
set session_replication_role = origin;

set role service_role;
select toss_unlink('11');
select toss_unlink('22');
select toss_unlink('999'); -- 모르는 번호는 조용히 넘어가요
reset role;
do $$ begin
  if exists (select 1 from auth.sessions) then raise exception 'FAIL: 로그인이 남았어요'; end if;
  if not exists (select 1 from toss_accounts where user_key = '11' and unlinked_at is not null) then raise exception 'FAIL: 근무가 남은 사장님이 지워졌어요'; end if;
  if (select status from jobs) <> 'closed' then raise exception 'FAIL: 연결을 끊은 사장님 공고가 열려 있어요'; end if;
  if (select status from applications where id = '00000000-0000-0000-0000-0000000000d1') <> 'confirmed' then raise exception 'FAIL: 확정된 근무가 바뀌었어요'; end if;
  if (select status from applications where id = '00000000-0000-0000-0000-0000000000d2') <> 'cancelled' then raise exception 'FAIL: 대기 신청이 남았어요'; end if;
  if (select phone from profiles where id = '00000000-0000-0000-0000-0000000000a1') = '' then raise exception 'FAIL: 근무 전에 연락처를 지웠어요'; end if;
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a2') or exists (select 1 from toss_accounts where user_key = '22') then raise exception 'FAIL: 계정이 남았어요'; end if;
  if (select phone from profiles where id = '00000000-0000-0000-0000-0000000000a2') <> '' then raise exception 'FAIL: 전화번호가 남았어요'; end if;
  if (select phone from profiles where id = '00000000-0000-0000-0000-0000000000a3') = '' then raise exception 'FAIL: 다른 사람이 지워졌어요'; end if;
end $$;

-- 근무가 끝나면 매일 도는 정리에서 지워져요
set session_replication_role = replica;
update applications set status = 'completed' where status = 'confirmed';
set session_replication_role = origin;
do $$ begin
  if toss_purge_unlinked() <> 1 then raise exception 'FAIL: 정리 개수'; end if;
  if exists (select 1 from toss_accounts where user_key = '11') then raise exception 'FAIL: 근무가 끝났는데 남았어요'; end if;
  if not exists (select 1 from toss_accounts where user_key = '33') then raise exception 'FAIL: 연결을 안 끊은 분이 지워졌어요'; end if;
end $$;
select '모두 통과' as result;
