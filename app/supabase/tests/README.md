# 보안 공격 시험 (로컬 Postgres)

실제 서버 대신 내 컴퓨터의 Postgres 16에서 "다른 계정으로 관리자 되기", "남의 근무에 평가 쓰기" 같은 공격이 막히는지 확인해요.

```sh
createdb gt
{ cat supabase/tests/local-auth-stub.sql; for f in supabase/migrations/00*.sql; do cat "$f"; echo; done; } | psql -q -v ON_ERROR_STOP=1 -d gt
psql -q -d gt -f supabase/tests/security-attack.sql
```

`(막혀야 함)` 아래에는 한국어 오류나 `permission denied`가, `(돼야 함)` 아래에는 결과가 나와야 해요.
`local-auth-stub.sql`은 Supabase의 `auth.uid()`와 역할(anon/authenticated)을 흉내 내는 시험용 파일이에요. 실제 서버에는 넣지 마세요.

## 회원 탈퇴 시험

위 공격 시험 다음에 이어서 실행해요. 진행 중 근무가 있으면 막히고, 탈퇴하면 로그인 계정·전화번호는 지워지고 근무 기록과 (일한 기록이 있으면) 이름은 3년 보관되는지 확인해요.

```sh
psql -q -d gt -f supabase/tests/withdraw.sql
```

## 알림 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 신청·확정·확정 취소·출근·퇴근·완료·결근·조건 변경 알림, 리마인더 중복 없음, 남의 알림 못 보기·직접 못 만들기를 확인해요.

```sh
psql -q -d gt -f supabase/tests/notifications.sql
```

## 취소·노쇼 규칙, 신고·문의 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 확정 후 취소가 24시간/3시간 기준으로 기록되는지, 노쇼는 시작 30분 뒤부터만 되는지, 노쇼 2번이면 신청이 막히고 운영자가 기록을 지우면 풀리는지, 신고가 운영자에게만 보이고 답변이 알림으로 가는지, 이용 정지가 공고·신청을 막는지 확인해요.

```sh
psql -q -d gt -f supabase/tests/cancel_report.sql
```

## 토스 로그인(0022) 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 회원이 토스 연결 표를 못 보는지, 토스에서 연결을 끊으면 그 사람만 로그아웃·탈퇴되는지, 끝나지 않은 근무가 있으면 끝난 뒤에 지워지는지 확인하고, 마지막에 `모두 통과`가 나와야 해요.

```sh
psql -q -d gt -f supabase/tests/toss-login.sql
```

## 점검 수정(0021) 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 날짜를 옮겨 노쇼 만들기·늦은 취소 지우기, 정지된 사장님의 공고 다시 열기, 반복 공고 두 벌, 탈퇴한 계정으로 쓰기 등이 막히는지 스스로 확인하고, 틀리면 오류로 멈춰요. 마지막에 `모두 통과`가 나와야 해요.

```sh
psql -q -d gt -f supabase/tests/review-fixes.sql
```

## 공고 내리기·계약서 보관(0023) 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 확정한 분이 있는 공고 내리기, 운영자가 내린 공고 다시 열기, 가게·현장 위치 몰래 옮기기, 이상한 이름·번호가 막히는지, 계약서가 동의한 때 그대로 남는지 확인하고, 마지막에 `모두 통과`가 나와야 해요.

```sh
psql -q -d gt -f supabase/tests/takedown.sql
```

## live-api.sh
`supabaseApi` 를 진짜 Postgres와 PostgREST 위에서 가입부터 공고·신청·확정·계약·신고까지 써 봐요. 0022까지만 적용한 DB와 모두 적용한 DB 두 벌로 돌려서, 새 migration을 적용하기 전에도 앱이 도는지 같이 확인해요. 실서버에는 접속하지 않아요.

## 새 일 알림(0024) 시험

새 DB에 `local-auth-stub.sql`과 migrations를 넣은 뒤 단독으로 실행해요. 켠 분께만, 하루 한 번, 낮에만, 사는 도시와 관심 업무가 맞을 때만 가는지 확인하고, 마지막에 `모두 통과`가 나와야 해요.

```sh
psql -q -d gt -f supabase/tests/job-alerts.sql
```
