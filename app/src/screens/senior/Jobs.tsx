import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, live, session } from '../../data';
import { isoDate } from '../../data/seed';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { Icon, TASK_FILTERS, TabBar, TaskIcon, dayLabel, hoursLabel, jobBadges, seniorTabs, taskKind, timeRange, useData } from '../../components/ui';
import type { JobView } from '../../data/api';

const ranges = {
  today: { label: '오늘', days: 0, from: 0 },
  tomorrow: { label: '내일', days: 1, from: 1 },
  week: { label: '이번 주', days: 6, from: 0 },
};
type RangeKey = keyof typeof ranges;
const plus = (n: number) => isoDate(new Date(Date.now() + n * 86_400_000));

function JobCard({ v }: { v: JobView }) {
  const { job, store, distanceLabel } = v;
  const min = minutesBetween(job.start, job.end);
  const badges = jobBadges(job);
  return (
    <Link to={`/s/jobs/${job.id}`} className="card job">
      <TaskIcon task={job.task} />
      <div className="meta">
        {badges.length > 0 && <div className="pills">{badges.map((b) => <span key={b.text} className={`pill ${b.cls}`}>{b.text}</span>)}</div>}
        <div className="title">{job.task}</div>
        <div className="store">{store.name} · {store.category}</div>
        <div className="when"><Icon name="clock" size={16} />{dayLabel(job.date)} {timeRange(job.start, job.end)} · {hoursLabel(min)}</div>
        <div className="bottom">
          <div>
            <div className="small muted">시급 {won(job.hourlyWage)}</div>
            <div className="money">{won(wageFor(job.hourlyWage, min))}</div>
          </div>
          <span className="pill lgreen"><Icon name="pin" size={14} />{distanceLabel}</span>
        </div>
      </div>
    </Link>
  );
}

export default function Jobs() {
  const [range, setRange] = useState<RangeKey>('week');
  const [kind, setKind] = useState<string>('all');
  const r = ranges[range];
  const jobs = useData(() => api.listJobs(session.seniorId, plus(r.from), plus(r.days)), [range]);
  const todays = useData(() => api.listJobs(session.seniorId, plus(0), plus(0)), []);
  const shown = jobs?.filter((v) => kind === 'all' || taskKind(v.job.task) === kind);
  const hot = (todays ?? []).slice(0, 6);

  return (
    <div className="phone">
      <div className="top yolk" style={{ paddingBottom: 20 }}>
        <div className="row">
          <span className="brand"><img src="./icon-192.png" alt="" width="32" height="32" style={{ borderRadius: 9 }} />감자일손</span>
          {live && session.guest ? (
            <Link to="/" className="pill" style={{ background: 'var(--ink)', color: '#fff', textDecoration: 'none', padding: '8px 14px', fontSize: 15 }}>로그인</Link>
          ) : (
            <span className="pill" style={{ background: 'rgba(255,255,255,.7)', padding: '6px 12px' }}><Icon name="pin" size={14} />내 주변</span>
          )}
        </div>
        <h1 style={{ fontSize: 26, marginTop: 6 }}>오늘, 집 근처에서<br />할 수 있는 일</h1>
        <div className="sub">원하는 날, 원하는 시간만 골라서 일해요.</div>
      </div>

      <div className="body" style={{ paddingTop: 18 }}>
        {hot.length > 0 && (
          <>
            <div className="section-title"><h2><span style={{ color: '#e0541e' }}>●</span> 오늘 바로 일할 수 있어요</h2><span>{todays?.length}건</span></div>
            <div className="scroll-x">
              {hot.map(({ job, store, distanceLabel }) => {
                const min = minutesBetween(job.start, job.end);
                return (
                  <Link key={job.id} to={`/s/jobs/${job.id}`} className="hot">
                    <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}><Icon name="bolt" size={13} />오늘 {job.start}</span>
                    <div className="t">{job.task}</div>
                    <div style={{ opacity: 0.9, fontSize: 15 }}>{store.name} · {distanceLabel}</div>
                    <div className="m">{won(wageFor(job.hourlyWage, min))}</div>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <div className="section-title"><h2>모든 일자리</h2><span>{shown ? `${shown.length}건` : ''}</span></div>
        <div className="seg" role="group" aria-label="날짜" style={{ background: '#ebe5d9' }}>
          {(Object.keys(ranges) as RangeKey[]).map((k) => (
            <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)}>{ranges[k].label}</button>
          ))}
        </div>
        <div className="scroll-x" role="group" aria-label="업무 종류">
          {TASK_FILTERS.map((f) => (
            <button key={f.kind} type="button" className="cat" aria-pressed={kind === f.kind} onClick={() => setKind(f.kind)}>
              {f.kind === 'all' ? <span style={{ width: 30, height: 30, display: 'grid', placeItems: 'center' }}>✦</span> : <TaskIcon kind={f.kind} size={30} />}
              {f.label}
            </button>
          ))}
        </div>

        {shown?.length === 0 && (
          <div className="empty">
            <TaskIcon kind="other" size={64} />
            <b style={{ color: 'var(--ink)' }}>조건에 맞는 일이 아직 없어요</b>
            <span className="small">다른 날짜나 업무를 골라 보세요. 새 공고가 올라오면 알려 드릴게요.</span>
          </div>
        )}
        {shown?.map((v) => <JobCard key={v.job.id} v={v} />)}

        <Link to="/o/post" className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, background: 'var(--owner-tint)', borderColor: '#f3d6bd' }}>
          <TaskIcon kind="shop" size={44} />
          <div style={{ flex: 1 }}>
            <b>사장님이세요?</b>
            <div className="small muted">오늘 필요한 일손, 3분이면 공고를 올려요</div>
          </div>
          <Icon name="chev" />
        </Link>
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
