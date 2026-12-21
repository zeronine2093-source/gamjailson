# Everything Claude Code(ECC)에서 가져온 것

- 원본: https://github.com/affaan-m/everything-claude-code (버전 2.2.3, 커밋 2cf567c, 2026-12-22 받음)
- 라이선스: MIT (`ECC-LICENSE`)
- Claude 가 개발할 때만 읽는 안내서다. 서비스 프로그램은 이 폴더를 쓰지 않는다.

| 종류 | 이름 | 언제 쓰나 |
|---|---|---|
| 스킬 | click-path-audit | 버튼이 안 먹거나 화면 상태가 이상할 때 |
| 스킬 | database-migrations | DB 구조 변경 파일을 만들거나 고칠 때 |
| 스킬 | postgres-patterns | 표·인덱스·권한 규칙(RLS)을 설계하거나 조회가 느릴 때 |
| 에이전트 | silent-failure-hunter | 오류가 났는데 표시 없이 넘어가는 곳을 찾아 달라고 할 때 |
| 에이전트 | database-reviewer | DB 변경과 권한 규칙을 점검해 달라고 할 때 |

## 원본에서 바꾼 것
- 이 저장소용 한국어 안내를 추가하고, 설명(description)에 쓰는 상황을 덧붙임
- 이 저장소에 없는 도구·스킬을 가리키는 부분과 자동·병렬 실행 권유를 뺌

## 넣지 않은 것
- 훅 전부: 모든 도구 사용과 세션 시작·종료 때 스크립트가 자동 실행됨
- MCP 설정, 설치 스크립트, 자동 학습·자동 반복 기능
- 쓰지 않는 언어용, 이미 Claude 에 있는 것과 겹치는 리뷰·보안 점검 도구

`database-migrations/examples/*.sql` 은 원본에 있던 시험용 예시다. 자동으로 실행되지 않으며 운영 DB 에서 돌리지 않는다.
