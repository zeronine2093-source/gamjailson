-- 0020 휴대폰 본인인증 (포트원 V2)
--
-- 흐름: 앱이 포트원 인증 창을 띄움 → 끝나면 Edge Function 'identity' 가 포트원 서버에 직접 결과를 물어봄
--       (비밀키는 함수 환경변수 PORTONE_API_SECRET 에만) → 이 표에 저장.
-- 사용자는 이 표를 읽기만 해요 (자기 것만). 쓰기는 함수(service_role)만 할 수 있어서 앱에서 "인증됨"으로 꾸밀 수 없어요.
-- 최소 수집: 이름·생년월일·휴대폰·통신사·외국인 여부만. CI 는 저장하지 않고, DI 는 해시로만 (같은 사람 중복 가입 막기).
-- 탈퇴하면 auth.users 삭제와 함께 지워져요 (on delete cascade).
-- is_test = 포트원 테스트 채널로 한 인증. 테스트는 가짜 정보라 중복 검사에서 빼요. 정식 오픈 때 테스트 기록은 지우고 다시 받아요.

create table if not exists identity_verifications (
  user_id uuid primary key references auth.users on delete cascade,
  portone_id text not null unique,           -- 포트원 본인인증 id (같은 인증을 두 번 못 써요)
  name text not null,
  birth_date date,
  phone text not null default '',
  operator text,
  is_foreigner boolean,
  di_hash text,                              -- sha256(DI)
  is_test boolean not null default false,
  verified_at timestamptz not null default now()
);

-- 정식 인증은 한 사람(DI)당 계정 하나
create unique index if not exists identity_di_unique on identity_verifications (di_hash) where not is_test and di_hash is not null;

alter table identity_verifications enable row level security;
drop policy if exists identity_read_own on identity_verifications;
create policy identity_read_own on identity_verifications for select using (user_id = auth.uid());
revoke all on identity_verifications from anon, authenticated;
grant select (user_id, verified_at, is_test) on identity_verifications to authenticated;
grant all on identity_verifications to service_role;

