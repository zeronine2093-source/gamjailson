# 스토어용 앱 (Capacitor)

웹앱(`app/`)을 그대로 감싸서 안드로이드·아이폰 앱으로 만들어요. 화면 코드는 하나예요.
웹에서 고친 것은 `npm run app:sync` 한 번이면 앱에도 들어가요.

- 앱 이름: 감자일손 / 앱 ID: `com.gamjailson.app` (스토어에 한 번 올리면 못 바꿔요)
- 안드로이드: `android/` · 아이폰: `ios/` · 아이콘 원본: `assets/`

## 1. 시험용 안드로이드 앱 받기 (무료, 컴퓨터 설치 없음)

GitHub가 자동으로 만들어 줘요.

1. 휴대폰에서 https://github.com/zeronine2093-source/gamjailson/releases/download/test-apk/gamjailson-test.apk 열기 (바로 내려받아져요)
2. 내려받은 파일을 눌러 설치 ("출처를 알 수 없는 앱" 허용)

또는 저장소의 **Actions** 탭 → **안드로이드 시험 앱 만들기**
2. 가장 위의 초록 체크 작업을 열고, 맨 아래 **Artifacts → gamjailson-debug-apk** 를 내려받기
3. 압축을 풀고 `app-debug.apk` 를 안드로이드 휴대폰으로 옮겨 설치 ("출처를 알 수 없는 앱" 허용 필요)

`app/` 이 바뀌어 main 에 합쳐질 때마다 새로 만들어져요. 직접 돌리려면 **Run workflow** 버튼.

## 2. 카카오 로그인이 앱에서도 되게 하기 (1번만)

앱에서는 카카오 로그인이 끝나면 `com.gamjailson.app://login` 주소로 앱에 돌아와요.

- Supabase → Authentication → URL Configuration → **Redirect URLs** 에 `com.gamjailson.app://login` 추가

카카오 개발자 콘솔은 바꿀 게 없어요 (카카오 → Supabase 로 돌아가는 주소는 그대로).

## 3. 컴퓨터에서 직접 만들기 (개발자용)

필요: Node 24 이상, 안드로이드는 Android Studio, 아이폰은 Mac + Xcode.

```bash
cd app
npm install
npm run app:android   # 웹 빌드 → 앱에 복사 → Android Studio 열기
npm run app:ios       # Mac 에서만
```

아이콘을 바꾸면 `assets/icon.png`(1024×1024)를 바꾼 뒤 `npx capacitor-assets generate`.

## 4. 스토어에 올리기

| | 구글 플레이 | 앱 스토어(아이폰) |
|---|---|---|
| 가입비 | 25달러 1번 | 연 99달러 |
| 필요한 것 | 안드로이드 빌드 서명 키(.jks, 잃어버리면 안 됨) | Mac + Xcode (또는 유료 클라우드 빌드) |
| 주의 | **개인** 계정은 출시 전 12명이 14일 동안 비공개 테스트해야 해요. **사업자(조직)** 계정은 면제 | 심사에서 "웹사이트를 감싼 앱"은 거절될 수 있어 앱 기능(위치 출근 등)을 설명해야 해요 |

추천 순서: 사업자등록 → 구글 플레이 **조직 계정**(12명 테스트 면제) → 안드로이드 먼저 출시 → 아이폰.

## 앱에서 달라지는 점

| 기능 | 앱에서 |
|---|---|
| 위치(출근 확인·가까운 일자리) | 처음 쓸 때 위치 권한을 물어봐요 |
| 전화하기 | 휴대폰 전화 앱이 열려요 |
| 카카오 로그인 | 앱 안 브라우저로 로그인 후 자동으로 돌아와요 (2번 설정 필요) |
| 서류함 CSV 내려받기 | 공유 창(카톡·메일·드라이브)으로 보내요 |
| 휴대폰 알림 | **다음 단계.** 웹 푸시는 앱 안에서 안 돼서 FCM(구글)·APNs(애플) 연결이 필요해요. 지금은 앱 안 알림함으로 봐요 |
