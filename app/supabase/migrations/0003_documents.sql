-- 서류 대행: 일일 근로계약서 동의, 월별 일용근로소득 지급명세 자료
alter table applications add column contract_agreed_at timestamptz;

-- 어르신 본인이 확정된 일의 계약서에 동의
create function agree_contract(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update applications set contract_agreed_at = now()
   where id = p_app and senior_id = auth.uid() and status = 'confirmed';
  if not found then raise exception '확정된 일만 계약할 수 있어요'; end if;
end $$;

-- 출근은 계약서 동의 후에만
create or replace function require_contract_before_checkin() returns trigger
language plpgsql as $$
begin
  if new.status = 'checked_in' and old.status = 'confirmed' and new.contract_agreed_at is null then
    raise exception '근로계약서에 먼저 동의해 주세요';
  end if;
  return new;
end $$;
create trigger trg_contract_before_checkin before update on applications
  for each row execute function require_contract_before_checkin();

-- 일당 원천세: (일급 - 15만) × 6% × 45%, 1,000원 미만 소액부징수, 지방세 10%
create function daily_income_tax(p_wage int) returns int language sql immutable as $$
  select case when t < 1000 then 0 else t end
  from (select floor(greatest(p_wage - 150000, 0) * 270 / 10000.0)::int as t) x $$;

-- 사장님: 월별 지급명세 자료 (본인 가게만)
create function wage_statement(p_store uuid, p_month date)
returns table (senior_id uuid, senior_name text, work_days int, total_wage int, income_tax int, local_tax int)
language sql security definer set search_path = public as $$
  with d as (
    select a.senior_id, p.name,
           floor(j.hourly_wage * extract(epoch from (j.end_time - j.start_time)) / 3600)::int as wage
    from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
    join profiles p on p.id = a.senior_id
    where s.id = p_store and s.owner_id = auth.uid() and a.status = 'completed'
      and date_trunc('month', j.date) = date_trunc('month', p_month)
  )
  select senior_id, name, count(*)::int, sum(wage)::int,
         sum(daily_income_tax(wage))::int, sum(floor(daily_income_tax(wage) * 0.1))::int
  from d group by senior_id, name;
$$;
