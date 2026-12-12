-- 공고 수정 (사용자 요청 2026-12-12)
-- 지원자가 있으면: 시급은 올리기만, 확정 인원보다 적게 못 줄임, 출근이 시작됐거나 지난 공고는 못 고침.
-- 날짜·시간·시급·업무가 바뀌면 지원자에게 표시하고 다시 동의를 받아요 (확정자는 계약서 다시 동의).
alter table applications add column if not exists job_changed_at timestamptz;

create or replace function guard_job_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_active int; v_confirmed int; v_started int;
begin
  new.store_id := old.store_id;
  new.five_plus := old.five_plus;
  select count(*) filter (where status in ('applied','confirmed')),
         count(*) filter (where status in ('confirmed','checked_in','checked_out','completed')),
         count(*) filter (where status in ('checked_in','checked_out','completed','no_show'))
    into v_active, v_confirmed, v_started
    from applications where job_id = old.id;
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task, new.headcount, new.note, new.todos)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task, old.headcount, old.note, old.todos) then
    if v_started > 0 then raise exception '이미 출근한 분이 있어서 고칠 수 없어요'; end if;
    if old.date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 공고는 고칠 수 없어요'; end if;
    if v_active > 0 and new.hourly_wage < old.hourly_wage then raise exception '지원자가 있으면 시급은 올리기만 할 수 있어요'; end if;
    if new.headcount < v_confirmed then raise exception '이미 확정한 인원보다 적게 줄일 수 없어요'; end if;
  end if;
  if new.status <> 'closed' then
    new.status := case when v_confirmed >= new.headcount then 'filled'::job_status_t else 'open'::job_status_t end;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_job_update on jobs;
create trigger trg_guard_job_update before update on jobs for each row execute function guard_job_update();

create or replace function notify_job_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.date, new.start_time, new.end_time, new.hourly_wage, new.task)
     is distinct from (old.date, old.start_time, old.end_time, old.hourly_wage, old.task) then
    update applications set job_changed_at = now(),
           contract_agreed_at = case when status = 'confirmed' then null else contract_agreed_at end
     where job_id = new.id and status in ('applied', 'confirmed');
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_job_change on jobs;
create trigger trg_notify_job_change after update on jobs for each row execute function notify_job_change();

-- 일하는 분: 바뀐 조건 확인 / 이번엔 못 해요 (조건이 바뀐 확정 건은 불이익 없이 취소)
create or replace function ack_job_change(p_app uuid) returns void
language sql security definer set search_path = public as $$
  update applications set job_changed_at = null where id = p_app and senior_id = auth.uid() $$;

create or replace function cancel_application(p_app uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_job uuid;
begin
  update applications set status = 'cancelled'
   where id = p_app and senior_id = auth.uid()
     and (status = 'applied' or (status = 'confirmed' and job_changed_at is not null))
  returning job_id into v_job;
  if v_job is null then raise exception '확정된 일은 사장님께 먼저 연락해 주세요'; end if;
  update jobs set status = 'open' where id = v_job and status = 'filled';
end $$;

grant execute on function ack_job_change(uuid), cancel_application(uuid) to authenticated;
