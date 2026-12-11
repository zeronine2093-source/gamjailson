-- 운영자용: 직거래 의심 신호 (src/domain/dropoff.ts 와 같은 규칙)
-- 최근 60일에 3번 이상 함께 일한 사장님-어르신 짝이 21일 넘게 끊겼으면 표시.
create function admin_dropoff_signals()
returns table (store_id uuid, senior_id uuid, shifts int, last_date date, quiet_days int, store_still_posting boolean)
language sql security definer set search_path = public as $$
  with me as (select 1 from profiles where id = auth.uid() and role = 'admin'),
  pairs as (
    select j.store_id, a.senior_id,
           count(*) filter (where j.date >= current_date - 60)::int as shifts,
           max(j.date) as last_date
    from applications a join jobs j on j.id = a.job_id
    where a.status = 'completed'
    group by j.store_id, a.senior_id
  )
  select p.store_id, p.senior_id, p.shifts, p.last_date, (current_date - p.last_date)::int,
         exists (select 1 from jobs j2 where j2.store_id = p.store_id and j2.date > p.last_date)
  from pairs p join me on true
  where p.shifts >= 3 and current_date - p.last_date >= 21
  order by 6 desc, 3 desc;
$$;
