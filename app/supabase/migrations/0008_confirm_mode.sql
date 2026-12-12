-- 확정 방식 (사용자 결정 2026-12-12)
-- 기본: 사장님이 지원자를 골라 확정. 켜면: 선착순 바로 확정 / 단골(이 가게 2번 이상 완료) 바로 확정.
alter table stores add column if not exists auto_confirm_first boolean not null default false;
alter table stores add column if not exists auto_confirm_regulars boolean not null default false;
grant select (auto_confirm_first, auto_confirm_regulars) on stores to anon, authenticated;

-- 지원할 때 남기는 한마디 (사장님만 봐요)
alter table applications add column if not exists message text check (char_length(message) <= 200);

create or replace function set_confirm_settings(p_store uuid, p_first boolean, p_regulars boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update stores set auto_confirm_first = p_first, auto_confirm_regulars = p_regulars
   where id = p_store and owner_id = auth.uid();
  if not found then raise exception 'not allowed'; end if;
end $$;

create or replace function auto_confirm_on_apply() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_job jobs; v_store stores; v_taken int; v_done int;
begin
  select * into v_job from jobs where id = new.job_id for update;
  select * into v_store from stores where id = v_job.store_id;
  if not (v_store.auto_confirm_first or v_store.auto_confirm_regulars) then return new; end if;
  select count(*) into v_taken from applications
   where job_id = v_job.id and status in ('confirmed','checked_in','checked_out','completed');
  if v_taken >= v_job.headcount then return new; end if;
  if not v_store.auto_confirm_first then
    select count(*) into v_done from applications a join jobs j on j.id = a.job_id
     where a.senior_id = new.senior_id and j.store_id = v_store.id and a.status = 'completed';
    if v_done < 2 then return new; end if;
  end if;
  update applications set status = 'confirmed' where id = new.id;
  if v_taken + 1 >= v_job.headcount then update jobs set status = 'filled' where id = v_job.id; end if;
  return new;
end $$;

drop trigger if exists trg_auto_confirm on applications;
create trigger trg_auto_confirm after insert on applications for each row execute function auto_confirm_on_apply();

-- 사장님: 지원자가 남긴 한마디
create or replace function application_messages(p_job uuid) returns table (application_id uuid, message text)
language sql stable security definer set search_path = public as $$
  select a.id, a.message from applications a join jobs j on j.id = a.job_id join stores s on s.id = j.store_id
   where a.job_id = p_job and s.owner_id = auth.uid() and a.message is not null;
$$;

grant execute on function set_confirm_settings(uuid, boolean, boolean), application_messages(uuid) to authenticated;
