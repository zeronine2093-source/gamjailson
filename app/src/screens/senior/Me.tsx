import { Link, useNavigate } from 'react-router-dom';
import { api, live, session } from '../../data';
import { resetMock } from '../../data/mockApi';
import { signOut } from '../../data/supabase';
import { won } from '../../domain/fees';
import { Icon, TabBar, TaskIcon, seniorTabs, useData } from '../../components/ui';

export default function Me() {
  const nav = useNavigate();
  const month = new Date().toISOString().slice(0, 7);
  const earn = useData(() => api.myEarnings(session.seniorId, month), []);
  const rec = useData(() => api.myRecord(session.seniorId), []);

  const stats: [string, string][] = [
    ['일한 횟수', rec ? `${rec.worked}번` : '…'],
    ['출근율', rec?.attendancePercent !== undefined ? `${rec.attendancePercent}%` : '-'],
    ['좋았어요', rec?.rating.goodPercent !== undefined ? `${rec.rating.goodPercent}%` : '-'],
    ['결근', rec ? `${rec.noShow}번` : '…'],
  ];

  return (
    <div className="phone">
      <div className="top yolk" style={{ paddingBottom: 22 }}>
        <div className="row">
          <h1>내 정보</h1>
          <span className="pill" style={{ background: 'rgba(255,255,255,.7)', padding: '6px 12px' }}><Icon name="shield" size={14} />기록은 내 것</span>
        </div>
        <div className="card" style={{ marginTop: 8, gap: 12 }}>
          <div className="row">
            <b>내 일 기록</b>
          </div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 4 }}>
            {stats.map(([l, v]) => (
              <div key={l} style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 800, fontSize: 20 }}>{v}</div>
                <div className="small muted" style={{ fontSize: 13.5 }}>{l}</div>
              </div>
            ))}
          </div>
          <div className="small muted">사장님들은 이 기록을 보고 확정해요. 누가 어떤 평가를 남겼는지는 보이지 않아요.</div>
        </div>
      </div>

      <div className="body">
        <div className="card">
          <div className="row"><b>이번 달 번 돈</b><span className="small muted">{earn?.count ?? 0}번 일함</span></div>
          <div style={{ fontWeight: 800, fontSize: 32, color: 'var(--leaf)', letterSpacing: '-.02em' }}>{earn ? won(earn.total) : '…'}</div>
        </div>

        <div className="grid3">
          {([['카카오 연결', 'shield', true], ['계좌 등록', 'won', false], ['보건증', 'star', false]] as const).map(([l, ic, done]) => (
            <div key={l} className="stat" style={{ gap: 6, padding: '14px 8px' }}>
              <span style={{ color: done ? 'var(--leaf)' : 'var(--faint)' }}><Icon name={ic} size={26} /></span>
              <b style={{ fontSize: 15 }}>{l}</b>
              <span style={{ color: done ? 'var(--leaf)' : 'var(--soft)' }}>{done ? '완료' : '준비 중'}</span>
            </div>
          ))}
        </div>

        {rec && rec.byTask.length > 0 && (
          <div className="card">
            <b>업무별로 잘한 일</b>
            {rec.byTask.map((t) => (
              <div key={t.task} className="row" style={{ gap: 10 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><TaskIcon task={t.task} size={34} />{t.task}</span>
                <span className="pill lgreen">{t.rating.goodPercent !== undefined ? `좋았어요 ${t.rating.goodPercent}%` : '평가 모으는 중'}</span>
              </div>
            ))}
          </div>
        )}

        <div className="card" style={{ padding: '6px 4px' }}>
          {([['/s/shifts', '근로계약서·내 일정', 'clock'], ['/s/jobs', '일자리 둘러보기', 'pin']] as const).map(([to, l, ic]) => (
            <Link key={l} to={to} className="row" style={{ minHeight: 54, padding: '0 14px', textDecoration: 'none' }}>
              <span style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 700 }}><Icon name={ic} size={20} />{l}</span>
              <Icon name="chev" />
            </Link>
          ))}
        </div>

        {live && !session.preview ? (
          <button className="link" type="button" onClick={() => signOut().then(() => nav('/', { replace: true }))}>로그아웃</button>
        ) : (
          <>
            <Link to="/o/jobs" className="small center" style={{ color: 'var(--owner)', fontWeight: 700 }}>사장님 화면으로 바꿔 보기 (시험용)</Link>
            <button className="link" type="button" onClick={() => { resetMock(); location.reload(); }}>예시 데이터 처음으로 되돌리기 (시험용)</button>
          </>
        )}
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
