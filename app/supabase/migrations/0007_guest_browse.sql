-- 로그인 안 한 손님도 홈(일자리 목록·상세)을 볼 수 있게.
-- 가게의 사업자번호와 QR 서명값은 누구에게도 표로 보여주지 않아요 (열 단위 권한).
revoke select on stores from anon, authenticated;
grant select (id, owner_id, name, category, address, lat, lng, plan) on stores to anon, authenticated;

drop policy if exists stores_read on stores;
create policy stores_read on stores for select using (true);
drop policy if exists jobs_read on jobs;
create policy jobs_read on jobs for select using (true);

grant execute on function store_rating(uuid) to anon;
