import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, live, session } from '../../data';
import { isoDate } from '../../data/seed';
import { marketName } from '../../domain/markets';
import { jobPay, minutesBetween, won } from '../../domain/fees';
import { Icon, TASK_FILTERS, TabBar, TaskIcon, dayLabel, hoursLabel, jobBadges, seniorTabs, taskKind, timeRange, useData } from '../../components/ui';
import type { JobView } from '../../data/api';

const plus = (n: number) => isoDate(new Date(Date.now() + n * 86_400_000));

function JobCard({ v }: { v: JobView }) {
  const { job, store, distanceLabel, workedHere } = v;
  const mkt = marketName(store.marketId);
  const min = minutesBetween(job.start, job.end);
  const badges = jobBadges(job);
  return (
    <Link to={`/s/jobs/${job.id}`} className="card job">
      <TaskIcon task={job.task} />
      <div className="meta">
        {(badges.length > 0 || workedHere || mkt || job.workAddress) && <div className="pills">{workedHere && <span className="pill green">일해 본 가게</span>}{job.workAddress && <span className="pill violet">현장 근무</span>}{mkt && <span className="pill yolk">{mkt}</span>}{badges.map((b) => <span key={b.text} className={`pill ${b.cls}`}>{b.text}</span>)}</div>}
        <div className="title">{job.task}</div>
        <div className="store">{store.name} · {store.category}{store.bizStatus === 'verified' && <span style={{ color: 'var(--leaf)', fontWeight: 700 }}> · <Icon name="shield" size={14} /> 사업자 확인</span>}</div>
        <div className="when"><Icon name="clock" size={16} />{dayLabel(job.date)} {timeRange(job.start, job.end)} · {hoursLabel(min)}</div>
        <div className="bottom">
          <div>
            <div className="small muted">시급 {won(job.hourlyWage)}</div>
            <div className="money">{won(jobPay(job))}</div>
          </div>
          <span className="pill lgreen"><Icon name="pin" size={14} />{job.workAddress ? job.workAddress.split(' ').slice(0, 3).join(' ') : distanceLabel}</span>
        </div>
      </div>
    </Link>
  );
}

export default function Jobs() {
  const [day, setDay] = useState<string>('all');
  const [kind, setKind] = useState<string>('all');
  const week = useData(() => api.listJobs(session.seniorId, plus(0), plus(6)), []);
  const days = Array.from({ length: 7 }, (_, i) => plus(i));
  const count = (d: string) => week?.filter((v) => v.job.date === d).length ?? 0;
  const todays = week?.filter((v) => v.job.date === plus(0));
  const shown = week?.filter((v) => (day === 'all' || v.job.date === day) && (kind === 'all' || taskKind(v.job.task) === kind));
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
                return (
                  <Link key={job.id} to={`/s/jobs/${job.id}`} className="hot">
                    <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}><Icon name="bolt" size={13} />오늘 {job.start}</span>
                    <div className="t">{job.task}</div>
                    <div style={{ opacity: 0.9, fontSize: 15 }}>{store.name} · {distanceLabel}</div>
                    <div className="m">{won(jobPay(job))}</div>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <div className="section-title"><h2>모든 일자리</h2><span>{shown ? `${shown.length}건` : ''}</span></div>
        <div className="scroll-x" role="group" aria-label="날짜">
          <button type="button" className="daychip" aria-pressed={day === 'all'} onClick={() => setDay('all')}>
            <span className="d">전체</span><span className="w">7일</span>
          </button>
          {days.map((d, i) => {
            const dt = new Date(d + 'T00:00:00');
            const n = count(d);
            return (
              <button key={d} type="button" className="daychip" aria-pressed={day === d} onClick={() => setDay(d)}>
                {n > 0 && <span className="n">{n}</span>}
                <span className="d">{i === 0 ? '오늘' : i === 1 ? '내일' : dt.getDate()}</span>
                <span className="w" style={dt.getDay() === 0 ? { color: '#d33' } : dt.getDay() === 6 ? { color: '#2a62d6' } : undefined}>{'일월화수목금토'[dt.getDay()]}</span>
              </button>
            );
          })}
        </div>
        <div className="scroll-x" role="group" aria-label="업무 종류">
          {TASK_FILTERS.map((f) => (
            <button key={f.kind} type="button" className="cat" aria-pressed={kind === f.kind} onClick={() => setKind(f.kind)}>
              {f.kind === 'all' ? <span style={{ width: 30, height: 30, display: 'grid', placeItems: 'center' }}>✦</span> : <TaskIcon kind={f.kind} size={30} />}
              {f.label}
            </button>
          ))}
        </div>

        {live && session.guest && (
          <Link to="/" className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, background: 'var(--leaf-tint)', borderColor: '#cfe9da', boxShadow: 'none' }}>
            <Icon name="star" size={24} />
            <div style={{ flex: 1 }}><b>관심 있는 일을 먼저 보고 싶다면</b><div className="small muted">카카오로 1분 가입하면 맞춤으로 보여 드려요</div></div>
            <Icon name="chev" />
          </Link>
        )}
        {shown?.length === 0 && (
          <div className="empty">
            <img src="./icon-192.png" alt="" width="84" height="84" style={{ borderRadius: 24, opacity: 0.9 }} />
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
