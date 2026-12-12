# Supabase + 카카오 로그인 연결 순서

계정 가입과 로그인은 직접 해 주세요. 키 값은 채팅에 붙여 넣지 말고, 아래 자리에 직접 넣어 주세요.
(공개용 anon/publishable 키는 앱에 들어가도 되는 값이에요. **service_role 키와 카카오 Client Secret, DB 비밀번호는 절대 앱·저장소에 넣지 마세요.**)

## 1. Supabase 프로젝트
1. https://supabase.com/dashboard → New project → 이름 `gamjailson`, 지역 Northeast Asia (Seoul), 무료 플랜
2. SQL Editor 에서 `supabase/migrations/` 의 파일을 번호 순서대로 붙여 넣고 실행 (0001 → 0004)
3. Project Settings → API 에서 **Project URL** 과 **anon(publishable) key** 확인

## 2. 카카오 개발자 앱
1. https://developers.kakao.com → 내 애플리케이션 → 애플리케이션 추가 (이름: 감자일손)
2. 앱 키 → **REST API 키** 확인 (= Supabase의 Client ID)
3. 카카오 로그인 → 활성화 ON, **Redirect URI** 에 `https://<프로젝트>.supabase.co/auth/v1/callback`
4. 카카오 로그인 → 동의항목 → 닉네임 "필수 동의"
5. 카카오 로그인 → 보안 → Client Secret 코드 생성, 활성화 (= Supabase의 Client Secret)
6. 앱 설정 → 플랫폼 → Web 사이트 도메인: `https://zeronine2093-source.github.io`, `http://localhost:5173`

## 3. Supabase에 카카오 연결
1. Authentication → Sign In / Providers → Kakao → Enable
2. Client ID = 카카오 REST API 키, Client Secret = 카카오 Client Secret
3. "Allow users without an email" 켜기 (이메일은 카카오 비즈앱 심사 후에만 받을 수 있어서)
4. Authentication → URL Configuration
   - Site URL: `https://zeronine2093-source.github.io/gamjailson/play/`
   - Redirect URLs: 위 주소와 `http://localhost:5173/`

## 4. 앱에 넣기
`app/.env.local` (저장소에 안 올라감):
```
VITE_SUPABASE_URL=https://<프로젝트>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable 키>
```
`npm run dev` → "카카오로 시작하기". 실제 로그인 버전은 `npm run build:live` 로 저장소 루트 `live/` 에 만들어요 (https://zeronine2093-source.github.io/gamjailson/live/). `npm run build:pages` 는 체험판(`play/`, 예시 데이터)을 만들어요.
