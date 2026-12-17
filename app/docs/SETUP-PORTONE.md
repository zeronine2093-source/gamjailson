# 휴대폰 본인인증 (포트원 V2) 설정

지금은 **테스트 채널**로만 연결해요. 요금이 나오지 않고, 인증 창에서 가짜 정보로 끝나요.
정식 오픈 직전에 실제 채널(본인확인 계약)로 바꾸면 코드 수정 없이 진짜 인증이 돼요.

## 구조

| 어디 | 무엇 | 비밀? |
| --- | --- | --- |
| 앱 빌드 (`app/.env.production`) | `VITE_PORTONE_STORE_ID` 상점 아이디, `VITE_PORTONE_CHANNEL_KEY` 채널 키 | 아니요, 공개 값 |
| Supabase Edge Function `identity` 의 Secrets | `PORTONE_API_SECRET` (V2 API Secret), `PORTONE_STORE_ID` (선택) | **예. 저장소·채팅에 절대 넣지 않아요** |
| DB | `identity_verifications` 표 (migration 0020) | 본인만 읽기, 쓰기는 함수만 |

흐름: 앱 → 포트원 인증 창 → 끝나면 앱이 `identity` 함수 호출 → 함수가 포트원 서버에 결과를 직접 확인(`GET https://api.portone.io/identity-verifications/{id}`) → `VERIFIED` 일 때만 저장.
휴대폰에서는 인증 창 대신 페이지가 옮겨 갔다가 `…/play/#/verify` 로 돌아와요.

저장하는 것: 이름, 생년월일, 휴대폰 번호, 통신사, 외국인 여부, DI 해시(중복 가입 막기). CI 는 저장하지 않아요. 탈퇴하면 함께 지워져요.

## 1. 포트원 콘솔 (사장님이 직접)

1. https://admin.portone.io 로그인 → **결제 연동** → **연동 정보**.
2. 위쪽이 **테스트** 모드인지 확인 → **채널 관리** → **채널 추가** → 본인인증 PG 선택 (다날 본인인증 추천, 없으면 KG이니시스 통합인증).
3. 같은 화면에서 확인할 값
   - 상점 아이디 `store-…` → 앱 빌드용 (공개 값)
   - 방금 만든 채널의 채널 키 `channel-key-…` → 앱 빌드용 (공개 값)
   - **V2 API Secret** → 다음 단계에서 Supabase 에 직접 붙여 넣기 (채팅에 보내지 마세요)

## 2. Supabase (사장님이 직접 비밀키만)

1. SQL Editor 에 `app/supabase/migrations/0020_identity.sql` 붙여 넣고 Run.
2. Edge Functions → **Deploy a new function** → 이름 `identity` → `app/supabase/functions/identity/index.ts` 내용 붙여 넣기 → Deploy.
3. Edge Functions → **Secrets** → `PORTONE_API_SECRET` = V2 API Secret 붙여 넣고 Save. (선택) `PORTONE_STORE_ID` = 상점 아이디.

## 3. 앱 빌드

`app/.env.production` 에 두 줄 추가 후 `npm run build:pages`:

```
VITE_PORTONE_STORE_ID=store-...
VITE_PORTONE_CHANNEL_KEY=channel-key-...
```

두 값이 없으면 앱은 예전처럼 "본인인증은 정식 오픈 때 열려요" 안내만 보여요.

## 정식 오픈 때

1. 포트원 콘솔 **실제(라이브)** 모드에서 본인인증 PG와 계약·채널 추가 (사업자등록증 필요, 건당 요금 발생).
2. `VITE_PORTONE_CHANNEL_KEY` 를 실제 채널 키로 바꾸고 다시 빌드.
3. 테스트 인증 기록 정리: `delete from identity_verifications where is_test;` → 모두 다시 인증받기.
