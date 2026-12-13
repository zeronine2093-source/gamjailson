# 보안 공격 시험 (로컬 Postgres)

실제 서버 대신 내 컴퓨터의 Postgres 16에서 "다른 계정으로 관리자 되기", "남의 근무에 평가 쓰기" 같은 공격이 막히는지 확인해요.

```sh
createdb gt
{ cat supabase/tests/local-auth-stub.sql; for f in supabase/migrations/00*.sql; do cat "$f"; echo; done; } | psql -q -v ON_ERROR_STOP=1 -d gt
psql -q -d gt -f supabase/tests/security-attack.sql
```

`(막혀야 함)` 아래에는 한국어 오류나 `permission denied`가, `(돼야 함)` 아래에는 결과가 나와야 해요.
`local-auth-stub.sql`은 Supabase의 `auth.uid()`와 역할(anon/authenticated)을 흉내 내는 시험용 파일이에요. 실제 서버에는 넣지 마세요.
