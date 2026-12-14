-- 0018 "시험 알림 보내기": 내 휴대폰으로 알림이 잘 오는지 스스로 확인 (나에게만, 1분에 한 번)
create or replace function send_test_notification() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  return notify(auth.uid(), 'test', '알림이 잘 와요 👍', '감자일손 알림을 이 휴대폰으로 받을 수 있어요.', '/alarms',
                'test:' || auth.uid() || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
end $$;
revoke execute on function send_test_notification() from public, anon;
grant execute on function send_test_notification() to authenticated;
