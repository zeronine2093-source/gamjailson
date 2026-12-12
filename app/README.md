# 감자일손 앱 (MVP)

어르신(55~69세)과 동네 식당·급식소를 잇는 단기 일자리 앱. 화면 시안과 같은 흐름으로 만든 웹앱이에요.
휴대폰 브라우저에서 열고 "홈 화면에 추가"하면 앱처럼 쓸 수 있어요 (스토어 등록비 없이 시작).

## 실행
```
cd app
npm install
npm run dev      # http://localhost:5173
npm test         # 도메인 규칙 테스트
npm run build    # dist/ 에 정적 파일
```
지금은 **예시 데이터(브라우저 저장소)** 로 돌아가요. 한 브라우저에서 어르신 화면(`#/s/jobs`)과 사장님 화면(`#/o/jobs`)을 오가며 신청 → 확정 → 출근 → 평가까지 해 볼 수 있어요.

## 공개 미리보기
https://zeronine2093-source.github.io/gamjailson/play/ (예시 데이터). 바꾼 뒤 `npm run build:pages` 로 저장소 루트의 `play/` 를 다시 만들어 커밋하면 GitHub Pages에 반영돼요. 실제 카카오 로그인 버전은 `npm run build:live` → `live/` (https://zeronine2093-source.github.io/gamjailson/live/).

## 무료로 운영하는 구성
| 부분 | 선택 | 무료 범위 |
|---|---|---|
| 화면 | React + Vite 웹앱 (PWA) | 정적 파일이라 GitHub Pages·Cloudflare Pages 무료 |
| DB·로그인 | Supabase 무료 플랜 | DB 500MB, 월 5만 명. 1주일 안 쓰면 일시정지 (다시 켜면 됨) |
| 로그인 | 카카오 로그인 (Supabase 기본 지원) | 무료. 문자 인증은 건당 비용이 들어 나중에 |
| 지도·길찾기 | 네이버 지도 링크 | 무료 |

## 핵심 규칙이 있는 곳
- `src/domain/fees.ts` 이용료 10%, 최대 5,000원
- `src/payment/` 급여 지급 방식. `direct`(사장님 직접 지급, 지금 기본) / `escrow`(선결제 후 지급대행, PG 연결 전). `VITE_PAYOUT_METHOD` 로 교체
- `src/domain/reputation.ts` 블라인드 상호평가·출근 기록. 개별 평가는 아무에게도 안 보이고 집계만, 3건 미만이면 숨김
- `src/domain/disclosure.ts` 사장님 요금제(기본/플러스)별 지원자 기록 공개 범위
- `src/domain/conversion.ts` 정식 채용 전환 (계약서·지원금 도움·기록 연속 혜택, 수수료율 미정, 법정 상한 안에서)
- `src/domain/documents.ts` 서류 대행: 일일 근로계약서(출근 전 앱에서 동의해야 출근 가능), 일용근로소득 원천세 계산·월별 지급명세 자료(CSV)
- `src/domain/dropoff.ts` 직거래 의심 신호 (운영자용, 자주 함께 일하던 짝이 끊기면 표시)
- `supabase/migrations/0001_init.sql` DB와 권한 규칙. 연락처·평가·요금제 제한을 **서버에서** 막아요

## 다음 할 일
- Supabase 프로젝트 만들고 `supabaseApi` 연결 (지금 `mockApi` 와 같은 `Api` 인터페이스)
- 카카오 로그인, 가게 QR 인쇄·스캔, 알림(문자/카카오), 관리자 화면(직거래 신호 포함)
- 서류 대행 다음 단계: 급여명세서, 지원금 자격 체크, 홈택스 제출 양식 그대로 내보내기
