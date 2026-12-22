#!/bin/bash
# 로컬 Postgres 16 + PostgREST 로 supabaseApi 전체를 시험해요 (실서버는 건드리지 않아요).
# 쓰는 법: POSTGREST=/경로/postgrest bash supabase/tests/live-api.sh   (루트로, 로컬 postgres 가 떠 있어야 해요)
# 아래 비밀값과 암호는 이 컴퓨터 안 시험용이에요.
cd "$(dirname "$0")/../.."
: "${POSTGREST:?PostgREST 실행 파일 경로가 필요해요}"
pkill -x postgrest; sleep .3
mk(){ su postgres -c "psql -qc 'drop database if exists $1 with (force)' -c 'create database $1'" ; cat supabase/tests/local-auth-stub.sql $2 - <<'Q' | su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $1" 2>&1 | grep ERROR
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub', current_setting('request.jwt.claim.sub', true)), '')::uuid $$;
grant usage on schema public to anon, authenticated, service_role;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c','d']) x;
insert into profiles (id, role, name, phone) values ('00000000-0000-0000-0000-00000000000d','admin','운영자','010-0000-0000');
Q
}
mk p22 "$(ls supabase/migrations/00*.sql | grep -v '002[34]' | tr '\n' ' ')" & mk p23 "$(ls supabase/migrations/00*.sql | tr '\n' ' ')" & wait
su postgres -c "psql -qc \"do \\\$\\\$ begin if not exists (select 1 from pg_roles where rolname='authenticator') then create role authenticator login noinherit password 'x'; end if; end \\\$\\\$; grant anon, authenticated, service_role to authenticator;\""
for n in 22 23; do PGRST_DB_URI="postgres://authenticator:x@127.0.0.1:5432/p$n" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=local-only-secret-local-only-secret-123 PGRST_SERVER_PORT=30$n nohup "$POSTGREST" >/tmp/postgrest-$n.log 2>&1 & done; sleep 1.5
LIVE_API=1 npx vitest run tests/live-api.test.ts
pkill -x postgrest
