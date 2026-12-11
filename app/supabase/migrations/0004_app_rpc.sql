-- 앱이 쓰는 나머지 함수들. 상태 변경은 모두 여기서만 (권한 확인 포함).

create function owns_app(p_app uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
                 where a.id = p_app and s.owner_id = auth.uid()) $$;

create function unconfirm_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  update applications set status = 'applied', contract_agreed_at = null where id = p_app and status = 'confirmed';
  update jobs set status = 'open' where id = (select job_id from applications where id = p_app);
end $$;

create function undo_check_in(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set status = 'confirmed', check_in_at = null, check_in_method = null
  where id = p_app and senior_id = auth.uid() and status = 'checked_in' $$;

create function check_out(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set status = 'checked_out', check_out_at = now()
  where id = p_app and senior_id = auth.uid() and status = 'checked_in' $$;

-- 사장님 근무 확인 + 정산 기록 (지급 방식은 앱 설정값을 받음)
create function complete_application(p_app uuid, p_method payout_method_t default 'direct') returns void
language plpgsql security definer set search_path = public as $$
declare v_wage int; v_fee int;
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  select floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)::int into v_wage
    from applications a join jobs j on j.id = a.job_id where a.id = p_app;
  v_fee := least(floor(v_wage * 0.1 / 10) * 10, 5000);
  update applications set status = 'completed' where id = p_app and status in ('checked_in', 'checked_out');
  insert into settlements (application_id, method, wage, fee, state)
  values (p_app, p_method, v_wage, v_fee, case when p_method = 'direct' then 'waiting_owner_transfer'::settlement_state_t else 'held'::settlement_state_t end)
  on conflict (application_id) do nothing;
end $$;

create function mark_no_show(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not owns_app(p_app) then raise exception 'not allowed'; end if;
  update applications set status = 'no_show' where id = p_app and status = 'confirmed';
end $$;

-- 어르신: 내 일정 + 확정된 일만 가게 전화번호
create function my_shifts() returns table (
  application_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  contract_agreed_at timestamptz, job_id uuid, owner_phone text)
language sql security definer set search_path = public as $$
  select a.id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.contract_agreed_at, a.job_id,
         case when a.status in ('confirmed','checked_in','checked_out','completed') then p.phone end
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id join profiles p on p.id = s.owner_id
  where a.senior_id = auth.uid() and a.status <> 'cancelled' and j.date >= current_date - 1
  order by j.date, j.start_time $$;

-- 사장님: 오늘 확정된 근무 (연락처 포함, 확정 이후라 공개)
create function store_shifts(p_store uuid, p_date date) returns table (
  application_id uuid, job_id uuid, status app_status_t, check_in_at timestamptz, check_out_at timestamptz, check_in_method text,
  senior_id uuid, name text, age_band text, phone text)
language sql security definer set search_path = public as $$
  select a.id, a.job_id, a.status, a.check_in_at, a.check_out_at, a.check_in_method, a.senior_id,
         left(p.name, 1) || '○' || right(p.name, 1), sn.age_band, p.phone
  from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
  join profiles p on p.id = a.senior_id join seniors sn on sn.id = a.senior_id
  where s.id = p_store and s.owner_id = auth.uid() and j.date = p_date
    and a.status in ('confirmed','checked_in','checked_out','completed','no_show') $$;

-- 어르신 본인 기록 (집계만)
create function my_record() returns table (worked int, no_show int, late int, attendance_pct int, rating_total int, good_pct int)
language sql security definer set search_path = public as $$
  with h as (
    select count(*) filter (where a.status in ('checked_in','checked_out','completed'))::int as worked,
           count(*) filter (where a.status = 'no_show')::int as no_show,
           count(*) filter (where a.check_in_at > (j.date + j.start_time) + interval '10 minutes')::int as late
    from applications a join jobs j on j.id = a.job_id where a.senior_id = auth.uid()),
  r as (
    select count(*)::int as total, count(*) filter (where rv.rating = 'good') as goods
    from reviews rv join applications a on a.id = rv.application_id
    where a.senior_id = auth.uid() and rv.from_role = 'owner')
  select h.worked, h.no_show, h.late,
         case when h.worked + h.no_show > 0 then round(h.worked * 100.0 / (h.worked + h.no_show))::int end,
         r.total, good_percent(r.goods, r.total)
  from h, r $$;

create function my_earnings(p_month date) returns table (cnt int, total int)
language sql security definer set search_path = public as $$
  select count(*)::int, coalesce(sum(floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)), 0)::int
  from applications a join jobs j on j.id = a.job_id
  where a.senior_id = auth.uid() and a.status = 'completed' and date_trunc('month', j.date) = date_trunc('month', p_month) $$;
