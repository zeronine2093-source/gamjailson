-- 개인정보처리방침·약관 동의 기록, 회원 탈퇴 (2026-12-14)
-- 원칙: 탈퇴하면 로그인 계정(카카오 연결)과 연락처·관심 정보는 바로 지워요.
--       근로계약서·임금 기록은 근로기준법(제42조, 3년)에 따라 남겨야 해서, 일한 기록이 있는 분은
--       이름만 3년 보관한 뒤 지워요 (purge_withdrawn). 기록은 지우지 않고(연쇄 삭제 없음) 익명 처리해요.

-- ───────── 약관 동의 기록 ─────────
alter table profiles add column if not exists terms_version text;        -- 동의한 약관 판
alter table profiles add column if not exists terms_agreed_at timestamptz; -- 이용약관 + 개인정보 수집·이용 동의 시각
alter table profiles add column if not exists location_agreed_at timestamptz; -- 위치기반서비스 이용약관 동의 시각
alter table profiles add column if not exists withdrawn_at timestamptz;   -- 탈퇴한 시각
alter table profiles add column if not exists retain_until date;          -- 법정 보관 끝나는 날 (이름 지우는 날)

-- 동의 시각은 서버 시계로 남겨요 (앱이 보낸 값 안 믿음)
create or replace function stamp_terms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('gamjailson.withdraw', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' or new.terms_version is distinct from old.terms_version then
    new.terms_agreed_at := case when new.terms_version is null then null else now() end;
    new.location_agreed_at := case when new.location_agreed_at is null then null else now() end;
  else
    new.terms_agreed_at := old.terms_agreed_at;
    new.location_agreed_at := old.location_agreed_at;
  end if;
  new.withdrawn_at := case when tg_op = 'INSERT' then null else old.withdrawn_at end;
  new.retain_until := case when tg_op = 'INSERT' then null else old.retain_until end;
  return new;
end $$;
drop trigger if exists trg_stamp_terms on profiles;
create trigger trg_stamp_terms before insert or update on profiles for each row execute function stamp_terms();

-- ───────── 탈퇴해도 기록은 남도록: 로그인 계정과 프로필의 연쇄 삭제 끊기 ─────────
-- (프로필 → 일하는 분 → 신청 → 정산까지 줄줄이 지워지면 근로계약서 보관 의무를 못 지켜요)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.profiles'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

-- ───────── 회원 탈퇴 ─────────
create or replace function withdraw_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  v_role role_t;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_records boolean;
begin
  if v_uid is null then raise exception '로그인이 필요해요'; end if;
  select role into v_role from profiles where id = v_uid;
  if v_role = 'admin' then raise exception '관리자 계정은 앱에서 탈퇴할 수 없어요'; end if;

  if v_role is not null then
    -- 앞으로 할 근무·진행 중인 근무가 있으면 먼저 정리해야 해요 (상대방이 기다리니까요)
    if exists (
      select 1 from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
       where (a.senior_id = v_uid or s.owner_id = v_uid)
         and ((a.status = 'confirmed' and j.date >= v_today)
           or (a.status in ('checked_in', 'checked_out') and j.date >= v_today - 7))) then
      raise exception '아직 끝나지 않은 근무가 있어요. 근무를 마치거나 확정을 취소한 뒤 탈퇴할 수 있어요';
    end if;

    -- 대기 중인 신청·제안은 취소, 사장님 공고는 마감
    update applications set status = 'cancelled' where senior_id = v_uid and status = 'applied';
    update applications set status = 'cancelled'
     where status = 'applied' and job_id in (select j.id from jobs j join stores s on s.id = j.store_id where s.owner_id = v_uid);
    update hire_proposals set status = 'declined'
     where status = 'proposed' and (senior_id = v_uid or store_id in (select id from stores where owner_id = v_uid));
    update job_series set active = false where store_id in (select id from stores where owner_id = v_uid);
    update jobs set status = 'closed'
     where status <> 'closed' and store_id in (select id from stores where owner_id = v_uid);

    -- 일한(일을 맡긴) 기록이 있으면 이름만 3년 보관, 없으면 바로 지움
    v_records := exists (
      select 1 from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
       where (a.senior_id = v_uid or s.owner_id = v_uid)
         and a.status in ('checked_in', 'checked_out', 'completed', 'no_show'));

    perform set_config('gamjailson.withdraw', 'on', true);
    update profiles set
      name = case when v_records then name else '탈퇴한 회원' end,
      phone = '',
      withdrawn_at = now(),
      retain_until = case when v_records then (v_today + interval '3 years')::date end
     where id = v_uid;
    perform set_config('gamjailson.withdraw', 'off', true);
    update seniors set experience = '', wanted_tasks = '{}', district = '', age_band = '' where id = v_uid;
  end if;

  -- 로그인 계정·카카오 연결·로그인 세션 삭제 (다시 가입하면 새 계정이 돼요)
  delete from auth.users where id = v_uid;
end $$;

-- 보관 기간이 끝난 탈퇴 회원 이름 지우기 (관리자 또는 예약 작업이 하루 한 번)
create or replace function purge_withdrawn() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not is_admin() then raise exception 'not allowed'; end if;
  update profiles set name = '탈퇴한 회원', retain_until = null
   where withdrawn_at is not null and retain_until is not null and retain_until < (now() at time zone 'Asia/Seoul')::date;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function withdraw_account() from public, anon;
grant execute on function withdraw_account() to authenticated;
revoke all on function purge_withdrawn() from public, anon;
grant execute on function purge_withdrawn() to authenticated;
revoke all on function stamp_terms() from public, anon, authenticated;
