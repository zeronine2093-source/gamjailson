import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { today } from '../../data/seed';
import { TabBar, clock, ownerTabs, useData } from '../../components/ui';

export default function Today() {
  const list = useData(() => api.todayShifts(session.storeId, today()), []);
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const jobOf = (id: string) => jobs?.find((j) => j.id === id);
  return (
    <div className="phone owner">
      <div className="top brown">
        <div style={{ fontWeight: 700, opacity: 0.9 }}>망원 국수집</div>
        <h1 style={{ fontSize: 30 }}>오늘 근무</h1>
      </div>
      <div className="body">
        {list?.length === 0 && <p className="muted">오늘 확정된 분이 없어요.</p>}
        {list?.map(({ application: a, senior }) => {
          const j = jobOf(a.jobId);
          const status = { confirmed: ['출근 전', 'orange'], checked_in: ['일하는 중', 'green'], checked_out: ['퇴근함 · 확인 필요', 'green'], completed: ['확인 완료', 'lgreen'], no_show: ['안 오심', 'orange'] }[a.status as string] ?? ['', ''];
          return (
            <div key={a.id} className={`card${a.status === 'checked_in' || a.status === 'checked_out' ? ' on' : ''}`}>
              <div className="row"><h2 style={{ fontSize: 22 }}>{senior.name} 님 · {j?.task}</h2><span className={`pill ${status[1]}`}>{status[0]}</span></div>
              <div>
                {a.checkInAt ? `${clock(a.checkInAt)} 출근` : `${j?.start} 시작`}
                {a.checkOutAt ? ` · ${clock(a.checkOutAt)} 퇴근` : ` · ${j?.end} 퇴근 예정`}
                {a.checkInMethod === 'qr' ? ' (QR)' : ''}
              </div>
              <div className="grid2">
                {senior.phone && <a className="ghost" href={`tel:${senior.phone}`}>전화하기</a>}
                {a.status !== 'completed' && a.status !== 'no_show' && (
                  <Link className="ghost" to={`/o/review/${a.id}`} style={{ background: 'var(--owner)', color: '#fff', border: 'none' }}>
                    {a.status === 'confirmed' ? '안 오셨어요' : '퇴근 확인'}
                  </Link>
                )}
                {a.status === 'completed' && <Link className="ghost" to={`/o/review/${a.id}`}>다시 보기</Link>}
              </div>
            </div>
          );
        })}
        <div className="card" style={{ border: 'none' }}>
          <h2 style={{ fontSize: 20 }}>가게 출근용 QR</h2>
          <div className="small muted">인쇄해서 주방 입구에 붙여 두세요. 위치가 안 잡힐 때 일하시는 분이 찍어요. (QR 인쇄는 다음 작업)</div>
        </div>
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
