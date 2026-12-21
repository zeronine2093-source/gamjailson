# 검토 도우미와 작업 지침 (Everything Claude Code에서 가져옴)

- 출처: https://github.com/affaan-m/everything-claude-code (MIT, `ECC-LICENSE`), v2.2.3, 커밋 `2cf567c`, 2026-12-22에 복사
- 전체(도우미 72개, 지침 329개) 중 이 앱(React·TypeScript·Supabase)에 맞는 것만 골랐어요. 파일 내용은 원본 그대로예요.
- 자동 실행 훅, MCP 설정, 설치 스크립트는 넣지 않았어요. 명령을 칠 때마다 외부 코드가 돌고, 공개 저장소에서 관리하기 어려워서예요.

| 도우미 (`agents/`) | 언제 |
|---|---|
| `database-reviewer` | DB migration·권한 규칙을 바꿀 때 |
| `security-reviewer` | 로그인·개인정보·결제·서버 함수를 바꿀 때 |
| `silent-failure-hunter` | 저장·불러오기 흐름을 바꿀 때 |
| `react-reviewer`, `a11y-architect` | 화면을 바꿀 때 (어르신이 쓰기 쉬운지 포함) |
| `code-reviewer`, `typescript-reviewer` | 그 밖의 코드 |
| `planner` | 큰 기능을 시작하기 전 |

지침(`skills/`): `postgres-patterns`, `database-migrations`, `react-patterns`, `accessibility`, `production-audit`(출시 전 점검), `click-path-audit`(버튼 흐름 점검), `ai-regression-testing`, `e2e-testing`

새로 받을 때는 원본의 같은 이름 파일로 바꾸고, 바뀐 내용을 읽어 본 뒤 이 문서의 커밋 번호를 고쳐요.
