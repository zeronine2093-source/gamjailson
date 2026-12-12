import { useParams, useNavigate } from 'react-router-dom';
import { api, needsLogin, session } from '../../data';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { getPayout } from '../../payment';
import { Back, Icon, TaskIcon, dayLabel, hoursLabel, jobBadges, timeRange, useData } from '../../components/ui';

export default function Detail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useData(() => api.getJob(session.seniorId, id), [id]);
  const mine = useData(() => (session.guest ? Promise.resolve([]) : api.myShifts(session.seniorId)), []);
  if (!v) return <div className="phone"><div className="body muted">불러오는 중…</div></div>;
  const { job, store, distanceLabel, storeLine } = v;
  const min = minutesBetween(job.start, job.end);
  const applied = mine?.some((s) => s.application.jobId === job.id);
  const badges = jobBadges(job);

  async function apply() {
    if (needsLogin(`/s/jobs/${job.id}`)) {
      nav('/');
      return;
    }
    await api.apply(session.seniorId, job.id);
    nav('/s/shifts');
  }

  return (
    <div className="phone">
      <div className="top white" style={{ paddingTop: 14, gap: 12 }}>
        <Back to="/s/jobs">목록</Back>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <TaskIcon task={job.task} size={72} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {badges.length > 0 && <div className="pills">{badges.map((b) => <span key={b.text} className={`pill ${b.cls}`}>{b.text}</span>)}</div>}
            <h1 style={{ fontSize: 26 }}>{job.task}</h1>
            <div className="muted" style={{ fontWeight: 600, fontSize: 16 }}>{store.name} · {store.category}</div>
          </div>
        </div>
      </div>
      <div className="body">
        <div className="grid3">
          <div className="stat"><span>받는 돈</span><b style={{ color: 'var(--leaf)' }}>{won(wageFor(job.hourlyWage, min))}</b></div>
          <div className="stat"><span>일하는 시간</span><b>{hoursLabel(min)}</b></div>
          <div className="stat"><span>거리</span><b>{distanceLabel}</b></div>
        </div>

        <div className="card" style={{ gap: 12 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--leaf)' }}><Icon name="clock" size={22} /></span>
            <div><b>{dayLabel(job.date)}</b><div className="muted small">{timeRange(job.start, job.end)}</div></div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--leaf)' }}><Icon name="won" size={22} /></span>
            <div><b>시급 {won(job.hourlyWage)}</b><div className="muted small">{getPayout().copy.seniorPayLine}</div></div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--leaf)' }}><Icon name="pin" size={22} /></span>
            <div style={{ flex: 1 }}>
              <b>{store.address}</b>
              <div><a href={`https://map.naver.com/p/search/${encodeURIComponent(store.address + ' ' + store.name)}`} target="_blank" rel="noreferrer" className="small" style={{ fontWeight: 700, color: 'var(--leaf)' }}>지도로 길 보기</a></div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--leaf)' }}><Icon name="people" size={22} /></span>
            <div><b>{job.headcount}명 모집</b></div>
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 18 }}>하는 일</h2>
          <div>{job.note || '가게에서 알려 드려요.'}</div>
        </div>

        <div className="card">
          <div className="row"><h2 style={{ fontSize: 18 }}>이 가게에서 일해 본 분들</h2><span style={{ color: '#e0a100' }}><Icon name="star" size={20} /></span></div>
          <div>{storeLine}</div>
          <div className="small muted">평가는 누가 남겼는지 알 수 없게 모아서만 보여 드려요.</div>
        </div>

        <div className="card" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', background: 'var(--leaf-tint)', borderColor: '#cfe9da', boxShadow: 'none' }}>
          <span style={{ color: 'var(--leaf)' }}><Icon name="shield" size={26} /></span>
          <div className="small">근로계약서는 앱이 자동으로 만들어요. 일한 기록도 차곡차곡 쌓여서 다음 일 구할 때 도움이 돼요.</div>
        </div>
      </div>
      <div className="foot">
        {applied ? (
          <button className="big" type="button" onClick={() => nav('/s/shifts')}>신청했어요 · 내 일정 보기</button>
        ) : (
          <button className="big" type="button" onClick={apply}>
            {session.guest ? '로그인하고 신청하기' : '이 일 신청하기'}
          </button>
        )}
        <p className="small muted center" style={{ margin: 0 }}>사장님이 확정하면 알려 드려요</p>
      </div>
    </div>
  );
}
