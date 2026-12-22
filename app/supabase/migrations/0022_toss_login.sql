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

-- 토스 앱에서 연결을 끊었을 때 (토스 검수 기준: 끊으면 사용자 정보가 남지 않아야 해요)
-- 1) 바로 모든 로그인을 끊고 2) 회원 탈퇴(0016 withdraw_account)와 똑같이 처리해요.
-- 끝나지 않은 근무가 있으면 상대방을 위해 남겨 두고, toss_purge_unlinked 가 매일 다시 시도해요.
create or replace function toss_withdraw_unlinked(p_uid uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_before text := coalesce(current_setting('request.jwt.claim.sub', true), '');
begin
  -- 그 사이 다시 로그인했으면 지우지 않아요
  perform 1 from public.toss_accounts where user_id = p_uid and unlinked_at is not null for update;
  if not found then return false; end if;

  -- 새 근무가 더 생기지 않게 먼저 정리해요 (이미 확정된 근무는 그대로 둬요)
  update public.applications set status = 'cancelled'
   where status = 'applied' and (senior_id = p_uid
      or job_id in (select j.id from public.jobs j join public.stores st on st.id = j.store_id where st.owner_id = p_uid));
  update public.hire_proposals set status = 'declined'
   where status = 'proposed' and (senior_id = p_uid or store_id in (select id from public.stores where owner_id = p_uid));
  update public.job_series set active = false where active and store_id in (select id from public.stores where owner_id = p_uid);
  update public.jobs set status = 'closed' where status <> 'closed' and store_id in (select id from public.stores where owner_id = p_uid);

  perform set_config('request.jwt.claim.sub', p_uid::text, true); -- withdraw_account 는 auth.uid() 로 누구인지 봐요
  begin
    perform public.withdraw_account();
  exception when raise_exception then
    perform set_config('request.jwt.claim.sub', v_before, true);
    return false; -- 끝나지 않은 근무
  end;
  perform set_config('request.jwt.claim.sub', v_before, true);
  return true;
end $$;

create or replace function toss_unlink(p_user_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  update public.toss_accounts set unlinked_at = now() where user_key = p_user_key returning user_id into v_uid;
  if v_uid is null then return; end if;
  delete from auth.sessions where user_id = v_uid;
  perform public.toss_withdraw_unlinked(v_uid);
end $$;

create or replace function toss_purge_unlinked() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select user_id from public.toss_accounts where unlinked_at is not null loop
    if public.toss_withdraw_unlinked(r.user_id) then n := n + 1; end if;
  end loop;
  return n;
end $$;

revoke all on function toss_withdraw_unlinked(uuid), toss_unlink(text), toss_purge_unlinked() from public, anon, authenticated;
grant execute on function toss_unlink(text), toss_purge_unlinked() to service_role;

-- 매일 새벽 4시(한국)에 다시 시도 (pg_cron 이 있는 실서버에서만)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('gamjailson-toss-purge', '0 19 * * *', 'select public.toss_purge_unlinked()');
  end if;
end $$;
