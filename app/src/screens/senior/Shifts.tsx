import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import type { ApplicationStatus } from '../../domain/types';
import { TabBar, dayLabel, seniorTabs, useData } from '../../components/ui';

const badge: Partial<Record<ApplicationStatus, { text: string; cls: string }>> = {
  applied: { text: '확정 기다리는 중', cls: 'orange' },
  confirmed: { text: '확정됐어요', cls: 'green' },
  checked_in: { text: '일하는 중', cls: 'green' },
  checked_out: { text: '사장님 확인 중', cls: 'lgreen' },
  completed: { text: '끝났어요', cls: 'lgreen' },
  no_show: { text: '못 가신 일', cls: 'orange' },
};

export default function Shifts() {
  const shifts = useData(() => api.myShifts(session.seniorId), []);
  return (
    <div className="phone">
      <div className="top yolk"><h1>내 일정</h1></div>
      <div className="body">
        {shifts?.length === 0 && (
          <p className="muted">
            아직 신청한 일이 없어요. <Link to="/s/jobs" style={{ fontWeight: 700, color: 'var(--leaf)' }}>일 찾으러 가기</Link>
          </p>
        )}
        {shifts?.map(({ application: a, view: { job, store, distanceLabel, ownerPhone } }) => {
          const b = badge[a.status];
          const active = a.status === 'confirmed' || a.status === 'checked_in';
          return (
            <div key={a.id} className={`card${active ? ' on' : ''}`}>
              {b && <span className={`pill ${b.cls}`}>{b.text}</span>}
              <h2>{dayLabel(job.date)} {job.start} · {job.task}</h2>
              <div>{store.name} · {distanceLabel}</div>
              {a.status === 'applied' && <div className="small muted">사장님이 확정하면 문자로 알려 드려요.</div>}
              {active && (
                <>
                  <div className="grid2">
                    {ownerPhone && <a className="ghost" href={`tel:${ownerPhone}`}>사장님 전화</a>}
                    <a className="ghost" href={`https://map.naver.com/p/search/${encodeURIComponent(store.address + ' ' + store.name)}`} target="_blank" rel="noreferrer">가는 길</a>
                  </div>
                  <Link className="big" to={`/s/work/${a.id}`} style={{ minHeight: 64, fontSize: 24 }}>
                    {a.status === 'confirmed' ? '도착했어요, 출근하기' : '일하는 중 · 퇴근하기'}
                  </Link>
                </>
              )}
              {(a.status === 'checked_out' || a.status === 'completed') && (
                <Link className="ghost" to={`/s/done/${a.id}`}>받을 돈·평가 보기</Link>
              )}
            </div>
          );
        })}
        <div className="card small" style={{ border: 'none' }}>
          일하는 날 아침 8시에 한 번 더 문자 드려요.
        </div>
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
