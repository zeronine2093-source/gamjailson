-- 0022 토스 앱인토스 로그인
-- 토스 회원 식별값(userKey, 우리 미니앱에서만 쓰는 번호)과 우리 계정을 이어요.
-- 쓰고 읽는 건 Edge Function 'toss-login'(service_role)만 해요. CI·생년월일은 저장하지 않아요.
-- 탈퇴하면 auth.users 와 함께 지워져요.

create table if not exists toss_accounts (
  user_key text primary key check (user_key ~ '^[0-9]+$'),
  user_id uuid not null unique references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  last_login_at timestamptz,
  unlinked_at timestamptz                  -- 토스 앱에서 연결을 끊은 시각 (다시 로그인하면 비워요)
);
alter table toss_accounts enable row level security;
revoke all on toss_accounts from anon, authenticated;
grant all on toss_accounts to service_role;

-- 토스 앱에서 연결을 끊었을 때: 모든 기기의 로그인 세션을 지워요.
-- 이미 받은 접속 토큰은 끝날 때까지(기본 1시간) 살아 있지만, 앱을 다시 열면 바로 로그아웃돼요. 근로 기록은 남고, 정보를 지우는 건 회원 탈퇴로 해요.
create or replace function toss_unlink(p_user_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  update public.toss_accounts set unlinked_at = now() where user_key = p_user_key returning user_id into v_uid;
  if v_uid is not null then
    delete from auth.sessions where user_id = v_uid;
  end if;
end $$;
revoke all on function toss_unlink(text) from public, anon, authenticated;
grant execute on function toss_unlink(text) to service_role;
