import { useParams, useNavigate } from 'react-router-dom';
import { api, session } from '../../data';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { getPayout } from '../../payment';
import { Back, dayLabel, hoursLabel, timeRange, useData } from '../../components/ui';

export default function Detail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const v = useData(() => api.getJob(session.seniorId, id), [id]);
  const mine = useData(() => api.myShifts(session.seniorId), []);
  if (!v) return <div className="phone"><div className="body">불러오는 중…</div></div>;
  const { job, store, distanceLabel, storeLine } = v;
  const min = minutesBetween(job.start, job.end);
  const applied = mine?.some((s) => s.application.jobId === job.id);

  return (
    <div className="phone">
      <div className="top white">
        <Back to="/s/jobs">뒤로</Back>
        <h1 style={{ fontSize: 34 }}>{job.task}</h1>
        <div className="muted" style={{ fontWeight: 700 }}>{store.name} · {store.category}</div>
      </div>
      <div className="body">
        <div className="card" style={{ display: 'grid', gridTemplateColumns: '74px minmax(0,1fr)', rowGap: 10 }}>
          <b className="muted">언제</b>
          <div><b>{dayLabel(job.date)}</b><br />{timeRange(job.start, job.end)}, {hoursLabel(min)}</div>
          <b className="muted">얼마</b>
          <div>
            <span className="money">{won(wageFor(job.hourlyWage, min))}</span>
            <br />
            <span className="small">시급 {won(job.hourlyWage)} · {getPayout().copy.seniorPayLine}</span>
          </div>
          <b className="muted">어디</b>
          <div>
            {store.address}, {distanceLabel}
            <br />
            <a href={`https://map.naver.com/p/search/${encodeURIComponent(store.address + ' ' + store.name)}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: 'var(--leaf)' }}>지도로 길 보기</a>
          </div>
        </div>
        <div className="card">
          <h2 style={{ fontSize: 22 }}>하는 일</h2>
          <div>{job.note || '가게에서 알려 드려요.'}</div>
        </div>
        <div className="card">
          <h2 style={{ fontSize: 22 }}>이 가게에서 일해 본 분들</h2>
          <div>{storeLine}</div>
          <div className="small muted">평가는 누가 남겼는지 알 수 없게 모아서만 보여 드려요.</div>
        </div>
      </div>
      <div className="foot">
        {applied ? (
          <button className="big" type="button" onClick={() => nav('/s/shifts')}>신청했어요 · 내 일정 보기</button>
        ) : (
          <button className="big" type="button" onClick={async () => { await api.apply(session.seniorId, job.id); nav('/s/shifts'); }}>이 일 신청하기</button>
        )}
        <p className="small muted center" style={{ margin: 0 }}>사장님이 확정하면 문자로 알려 드려요</p>
      </div>
    </div>
  );
}
