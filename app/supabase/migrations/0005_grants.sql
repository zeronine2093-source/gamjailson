-- 새 Supabase 프로젝트는 SQL로 만든 표에 API 권한(GRANT)을 자동으로 주지 않을 수 있어요.
-- 그러면 "permission denied for table ..." 오류가 나요.
-- 표 접근 자체는 열어 주되, 누가 어떤 행을 보고 바꾸는지는 RLS 정책이 그대로 막아요.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- 로그인 전 화면에서 쓸 수 있는 건 읽기만 (RLS가 공개된 행만 보여줘요)
grant select on all tables in schema public to anon;

-- 앞으로 만드는 표·함수에도 같은 권한
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
alter default privileges in schema public grant select on tables to anon;
