# STATUS — 감자일손 (gamjailson)
갱신: 2026-12-22

## 상태
개발 중

## 마지막 작업
- 2026-12-22: Everything Claude Code에서 검토 도우미 8개·지침 8개 설치, 그 도우미로 앱 점검 후 수정: 오전 9시 전 날짜 오류, 공고 중복 등록, 불러오기 실패 시 다시 시도, 글씨 대비·버튼 크기. DB 수정안 0021 작성(로컬 시험 통과, 실서버 미적용)
- 2026-12-21: STATUS.md와 CLAUDE.md 작업 종료 규칙 추가
- 2026-12-21: 본인인증 켜기: 포트원 상점 아이디·테스트 채널 키(공개 값) 넣고 play 다시 빌드 (#29)
- 2026-12-21: 휴대폰 본인인증: 포트원 V2 연결(테스트 채널), 서버 확인 함수, DB 0020, 내 정보 본인인증 타일 (#25)
- 2026-12-18: 대표 전화 추가: 고객센터 전화 문의, 약관·개인정보처리방침 연락처, 랜딩 페이지 아래 (#28)
- 2026-12-17: 시험 APK를 바로 받을 수 있는 링크(Releases)로 올리기 (#27)
- 2026-12-17: 스토어용 앱(Capacitor): 안드로이드·아이폰 프로젝트, 위치 권한, 앱용 카카오 로그인, 시험 APK 자동 빌드 (#26)
- 2026-12-17: UI 리파인: Pretendard 글꼴, 차분한 색·얇은 테두리 카드 (#24)

## 다음 작업
- DB 0021 실서버에 적용 (app/supabase/migrations/0021_review_fixes.sql, Supabase SQL Editor)
- 본인인증 정식 오픈 때 실연동 채널로 바꾸기 (app/docs/SETUP-PORTONE.md "정식 오픈 때")
- 스토어에 올리기 (app/docs/STORE-APP.md 4장, 진행 여부 미확인)

## 막힌 것
- 미확인

## 배포
- 사전 신청 페이지: 저장소 루트 index.html, GitHub Pages (README 기준)
- 앱 공개 미리보기: https://zeronine2093-source.github.io/gamjailson/play/ (실제 카카오 로그인·Supabase DB)
- 시험용 안드로이드 앱: GitHub Releases test-apk (main에 app/ 변경이 합쳐지면 자동 빌드)
- 마지막 main 반영: 2026-12-21 (#29)

## 비용
- GitHub Pages, Supabase 무료 플랜 사용 (app/README.md 기준, 실제 청구 미확인)
- 포트원 본인인증: 테스트 채널 사용 중, 정식 비용 미확인
