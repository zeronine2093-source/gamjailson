import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { resetMock } from '../../data/mockApi';
import { won } from '../../domain/fees';
import { TabBar, seniorTabs, useData } from '../../components/ui';

export default function Me() {
  const month = new Date().toISOString().slice(0, 7);
  const earn = useData(() => api.myEarnings(session.seniorId, month), []);
  const rec = useData(() => api.myRecord(session.seniorId), []);
  return (
    <div className="phone">
      <div className="top yolk"><h1>내 정보</h1></div>
      <div className="body">
        <div className="card" style={{ border: 'none' }}>
          <b className="muted">이번 달 번 돈</b>
          <div style={{ font: '36px Jua, sans-serif', color: 'var(--leaf)' }}>{earn ? won(earn.total) : '…'}</div>
          <div className="small">{earn?.count ?? 0}번 일했어요</div>
        </div>
        {rec && (
          <div className="card" style={{ border: 'none' }}>
            <b className="muted">내 기록 (사장님들이 보는 내용)</b>
            <div>지금까지 {rec.worked}번 일했어요{rec.attendancePercent !== undefined ? ` · 출근율 ${rec.attendancePercent}%` : ''}</div>
            <div>{rec.rating.goodPercent !== undefined ? `"좋았어요" ${rec.rating.goodPercent}%` : '평가는 3건 이상 모이면 보여요'}</div>
            <div className="small muted">누가 어떤 평가를 남겼는지는 보이지 않아요.</div>
          </div>
        )}
        <Link to="/o/jobs" style={{ color: 'var(--owner)', fontWeight: 700 }}>사장님 화면으로 바꿔 보기 (시험용)</Link>
        <button className="link" type="button" onClick={() => { resetMock(); location.reload(); }}>
          예시 데이터 처음으로 되돌리기 (시험용)
        </button>
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
