import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { isoDate } from '../../data/seed';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { TabBar, dayLabel, hoursLabel, seniorTabs, timeRange, useData } from '../../components/ui';

const ranges = {
  today: { label: '오늘', days: 0, from: 0 },
  tomorrow: { label: '내일', days: 1, from: 1 },
  week: { label: '이번 주', days: 6, from: 0 },
};
type RangeKey = keyof typeof ranges;
const plus = (n: number) => isoDate(new Date(Date.now() + n * 86_400_000));

export default function Jobs() {
  const [range, setRange] = useState<RangeKey>('today');
  const r = ranges[range];
  const jobs = useData(() => api.listJobs(session.seniorId, plus(r.from), plus(r.days)), [range]);

  return (
    <div className="phone">
      <div className="top yolk">
        <div className="row">
          <h1>일 찾기</h1>
          <span className="pill" style={{ background: '#fff' }}>망원동 근처</span>
        </div>
        <div className="seg" role="group" aria-label="날짜">
          {(Object.keys(ranges) as RangeKey[]).map((k) => (
            <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)}>
              {ranges[k].label}
            </button>
          ))}
        </div>
      </div>
      <div className="body">
        {jobs?.length === 0 && <p className="muted">이 날은 아직 올라온 일이 없어요. 다른 날을 골라 보세요.</p>}
        {jobs?.map(({ job, store, distanceLabel }) => {
          const min = minutesBetween(job.start, job.end);
          return (
            <Link key={job.id} to={`/s/jobs/${job.id}`} className="card">
              <div className="row">
                <h2>{job.task}</h2>
                <span className="pill lgreen">{distanceLabel}</span>
              </div>
              <b>{store.name}</b>
              <div>
                {dayLabel(job.date)} {timeRange(job.start, job.end)} ({hoursLabel(min)})
              </div>
              <div className="money">
                시급 {won(job.hourlyWage)} · {won(wageFor(job.hourlyWage, min))}
              </div>
            </Link>
          );
        })}
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
