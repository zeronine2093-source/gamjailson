-- 출근 버튼 확인 거리 200m → 1km (실내·큰 현장 GPS 오차 감안). QR 출근은 그대로
create or replace function check_in(p_app uuid, p_lat double precision, p_lng double precision, p_qr text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_store stores; v_job jobs; v_lat double precision; v_lng double precision; v_dist double precision;
begin
  select s.* into v_store from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.id = p_app and a.senior_id = auth.uid() and a.status = 'confirmed';
  if not found then raise exception '확정된 일만 출근할 수 있어요'; end if;
  select j.* into v_job from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  if p_qr is not null then
    if p_qr <> v_store.checkin_secret then raise exception 'QR이 맞지 않아요'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'qr' where id = p_app;
  else
    if v_job.work_address is not null then
      v_lat := v_job.work_lat; v_lng := v_job.work_lng;
      if v_lat is null then raise exception '이 현장은 위치 출근이 안 돼요. 사장님 휴대폰의 출근 QR을 찍어 주세요'; end if;
    else
      v_lat := v_store.lat; v_lng := v_store.lng;
    end if;
    v_dist := 2 * 6371000 * asin(sqrt(
      power(sin(radians(p_lat - v_lat) / 2), 2) +
      cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2)));
    if v_dist > 1000 then raise exception '일하는 곳과 너무 멀어요 (1km 안에서 눌러 주세요)'; end if;
    update applications set status = 'checked_in', check_in_at = now(), check_in_method = 'location' where id = p_app;
  end if;
end $$;
