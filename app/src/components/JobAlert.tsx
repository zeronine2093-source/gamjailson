import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../data';
import { toKorean } from '../data/errors';
import { isToss } from '../platform';
import { useData, useOnce } from './ui';

/** 일하는 분: 사는 도시에 관심 있는 일이 올라오면 하루 한 번 알려 주기. 본인이 켜야만 보내요 */
export default function JobAlert() {
  const saved = useData(() => api.jobAlert(), []);
  const [on, setOn] = useState<boolean>();
  const [err, setErr] = useState('');
  const [busy, once] = useOnce();
  const here = useLocation().pathname;
  if (saved === undefined) return null;
  const now = on ?? saved;
  const turn = (to: boolean) => once(async () => {
    setErr('');
    try {
      await api.setJobAlert(to);
      setOn(to);
    } catch (e) {
      setErr(toKorean(e));
    }
  });
  return (
    <div className="card">
      <b>{now ? '새 일 알림이 켜져 있어요' : '새 일이 올라오면 알려 드릴까요?'}</b>
      <div className="small muted" role="status">
        사시는 도시에 관심 있는 일이 올라오면 하루에 한 번, 아침 8시부터 밤 9시 사이에 {isToss ? '하루일손 알림함에 ' : ''}알려 드려요.
      </div>
      {now && !isToss && here !== '/alarms' && <Link to="/alarms?r=senior" className="small tap" style={{ color: 'var(--main)', fontWeight: 700 }}>휴대폰 화면에도 뜨게 하기</Link>}
      {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
      {now
        ? <button className="link" type="button" disabled={busy} onClick={() => turn(false)}>알림 끄기</button>
        : <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--main)', color: 'var(--main)' }} onClick={() => turn(true)}>새 일 알림 켜기</button>}
    </div>
  );
}
