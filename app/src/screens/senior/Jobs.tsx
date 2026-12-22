import { Brand, DayBar, DayScene } from '../../components/Brand';
import { isToss } from '../../platform';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, live, session } from '../../data';
import { Bell } from '../../components/Notify';
import { isoDate } from '../../data/seed';
import { marketName } from '../../domain/markets';
import { jobPay, minutesBetween, won } from '../../domain/fees';
import { Icon, Skeleton, TASK_FILTERS, TabBar, TaskIcon, dayLabel, hoursLabel, jobBadges, ownerTabs, seniorTabs, taskKind, timeRange, useData } from '../../components/ui';
import type { JobView } from '../../data/api';
import { sortByDistance, type LatLng } from '../../domain/geo';
import { startOf } from '../../domain/cancel';
import { CITIES, cityOf, inCity, type City } from '../../domain/region';
import { distanceText, workPlace } from '../../domain/place';
import { refreshPosition, savedPosition } from '../../data/position';
import JobAlert from '../../components/JobAlert';
import { CoupangBanner } from '../../components/CoupangBanner';

const CITY_KEY = 'gamjailson-city';
const plus = (n: number) => isoDate(new Date(Date.now() + n * 86_400_000));

function JobCard({ v, me, wanted }: { v: JobView; me: LatLng | null; wanted: boolean }) {
  const { job, store, workedHere } = v;
  const dist = distanceText(v, me);
  const mkt = marketName(store.marketId);
  const min = minutesBetween(job.start, job.end);
  const badges = jobBadges(job);
  return (
    <Link to={`/s/jobs/${job.id}`} className="card job">
      <TaskIcon task={job.task} />
      <div className="meta">
        {(wanted || workedHere || job.workAddress || mkt || badges.length > 0) && <div className="pills">{wanted && <span className="pill sun">관심 업무</span>}{workedHere && <span className="pill green">일해 본 가게</span>}{job.workAddress && <span className="pill violet">현장 근무</span>}{mkt && <span className="pill sun">{mkt}</span>}{badges.slice(0, wanted || workedHere || job.workAddress || mkt ? 1 : 2).map((b) => <span key={b.text} className={`pill ${b.cls}`}>{b.text}</span>)}</div>}
        <div className="title">{job.task}</div>
        <div className="store">{store.name}{dist ? ` · ${dist}` : job.workAddress ? ` · ${job.workAddress.split(' ').slice(0, 3).join(' ')}` : ''}{store.bizStatus === 'verified' && <span style={{ color: 'var(--leaf)', fontWeight: 700 }}> · <Icon name="shield" size={15} /> 확인된 가게</span>}</div>
        <div className="when">{dayLabel(job.date)} {timeRange(job.start, job.end)} <span className="muted" style={{ fontWeight: 500 }}>({hoursLabel(min)})</span></div>
        <DayBar start={job.start} end={job.end} />
        <div className="money">{won(jobPay(job))} <span className="small muted" style={{ fontWeight: 500 }}>시급 {won(job.hourlyWage)}</span></div>
      </div>
    </Link>
  );
}

export default function Jobs() {
  const [day, setDay] = useState<string>('all');
  const [kind, setKind] = useState<string>('all');
  const loaded = useData(() => api.listJobs(session.seniorId, plus(0), plus(27)), []);
  const profile = useData(() => (session.guest || session.role === 'owner' ? Promise.resolve(undefined) : api.myProfile(session.seniorId)), []);
  const [picked, setPicked] = useState<City | 'all' | null>(() => (localStorage.getItem(CITY_KEY) as City | 'all' | null));
  // 고른 적이 없으면 내가 사는 도시부터 보여요
  const city: City | 'all' = picked ?? cityOf(profile?.district ?? '') ?? 'all';
  const pickCity = (c: City | 'all') => { localStorage.setItem(CITY_KEY, c); setPicked(c); };
  // 이미 시작한 일은 신청할 수 없으니 빼요
  const open = loaded?.filter((v) => startOf(v.job.date, v.job.start) > new Date());
  const week = open?.filter((v) => inCity(city, workPlace(v.job, v.store).address, v.job.workAddress ? null : v.store.marketId));
  const wants = new Set((profile?.wantedTasks ?? []).map(taskKind));
  const isWanted = (v: JobView) => wants.has(taskKind(v.job.task));
  const [me, setMe] = useState<LatLng | null>(savedPosition);
  const [locMsg, setLocMsg] = useState('');
  const locate = () => {
    setLocMsg('위치 확인 중…');
    refreshPosition().then((p) => { setMe(p); setLocMsg(''); }).catch(() => setLocMsg('위치를 못 찾았어요. 휴대폰 설정에서 위치를 켜 주세요.'));
  };
  useEffect(() => {
    // 전에 위치를 허락했으면 조용히 새로 받아요
    if (me) refreshPosition().then(setMe).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 위치를 알면 가까운 순, 모르면 관심 업무 먼저
  const near = (list?: JobView[]) => list && (me ? sortByDistance(list, me, (v) => workPlace(v.job, v.store)) : [...list.filter(isWanted), ...list.filter((v) => !isWanted(v))]);
  const days = Array.from({ length: 7 }, (_, i) => plus(i));
  const count = (d: string) => week?.filter((v) => v.job.date === d).length ?? 0;
  const later = week?.filter((v) => v.job.date > plus(6)).length ?? 0;
  const todays = near(week?.filter((v) => v.job.date === plus(0)));
  const shown = near(week?.filter((v) => (day === 'all' || (day === 'later' ? v.job.date > plus(6) : v.job.date === day)) && (kind === 'all' || taskKind(v.job.task) === kind)));

  return (
    <div className="phone">
      <div className="top sun" style={{ paddingBottom: 20 }}>
        <div className="row">
          <Brand />
          {live && session.guest ? (
            <Link to="/" className="pill tap" style={{ background: 'var(--ink)', color: '#fff', textDecoration: 'none', padding: '8px 14px', fontSize: 15 }}>로그인</Link>
          ) : (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="pill tap" onClick={locate} style={{ background: me ? 'var(--main)' : 'rgba(255,255,255,.7)', color: me ? '#fff' : 'var(--ink)', padding: '6px 12px', border: 0, fontFamily: 'inherit', cursor: 'pointer' }}><Icon name="pin" size={14} />{me ? '가까운 순' : '내 주변 보기'}</button>
            <Bell role="senior" />
            </span>
          )}
        </div>
        <h1 style={{ marginTop: 4 }}>오늘, 집 근처에서<br />할 수 있는 일</h1>
        <div className="sub" role="status">{locMsg || (me ? '내 위치에서 가까운 일부터 보여 드려요.' : '원하는 날, 원하는 시간만 골라서 일해요.')}</div>
        {!me && !locMsg && <button type="button" onClick={locate} style={{ marginTop: 10, background: '#fff', border: 0, borderRadius: 99, padding: '12px 18px', minHeight: 48, fontWeight: 700, fontSize: 16, fontFamily: 'inherit', cursor: 'pointer' }}><Icon name="pin" size={16} /> 내 위치로 가까운 일 먼저 보기</button>}
      </div>

      <div className="body" style={{ paddingTop: 18 }}>
        <div className="section-title"><h2>{todays?.length ? `오늘 바로 할 수 있는 일 ${todays.length}건` : '일자리'}</h2><span>{shown ? `모두 ${shown.length}건` : ''}</span></div>
        <div className="seg3" role="group" aria-label="지역">
          {(['all', ...CITIES] as const).map((c) => <button key={c} type="button" aria-pressed={city === c} onClick={() => pickCity(c)}>{c === 'all' ? '전체 지역' : c}</button>)}
        </div>
        <div className="scroll-x" role="group" aria-label="날짜">
          <button type="button" className="daychip" aria-pressed={day === 'all'} onClick={() => setDay('all')}>
            <span className="d">전체</span><span className="w">4주</span>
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
          <button type="button" className="daychip" aria-pressed={day === 'later'} onClick={() => setDay('later')}>
            {later > 0 && <span className="n">{later}</span>}
            <span className="d">그 뒤</span><span className="w">일주일 뒤</span>
          </button>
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
          <Link to="/" className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, background: 'var(--main-tint)', boxShadow: 'none' }}>
            <Icon name="star" size={24} />
            <div style={{ flex: 1 }}><b>관심 있는 일을 먼저 보고 싶다면</b><div className="small muted">{isToss ? '토스로' : '카카오로'} 1분 가입하면 맞춤으로 보여 드려요</div></div>
            <Icon name="chev" />
          </Link>
        )}
        {!shown && <Skeleton />}
        {shown?.length === 0 && (
          <div className="empty">
            <DayScene small />
            <b style={{ color: 'var(--ink)' }}>{open?.length === 0 ? '지금은 올라온 일이 없어요' : '조건에 맞는 일이 아직 없어요'}</b>
            <span className="small">{open?.length === 0 ? '사장님이 공고를 올리면 바로 여기에 보여요. ' : '다른 날짜나 업무를 골라 보세요.'}</span>
            {!!open?.length && <button type="button" className="ghost" onClick={() => { pickCity('all'); setDay('all'); setKind('all'); }}>모든 일 {open.length}건 보기</button>}
          </div>
        )}
        {shown?.length === 0 && !session.guest && session.role !== 'owner' && <JobAlert />}
        {shown?.map((v) => <JobCard key={v.job.id} v={v} me={me} wanted={isWanted(v)} />)}

        {!!shown?.length && !session.guest && session.role !== 'owner' && <JobAlert />}
        {shown && shown.length > 0 && <CoupangBanner where="jobs" />}

        {/* 이미 일하는 분으로 가입했으면 사장님 화면을 쓸 수 없으니 보여 주지 않아요 */}
        {(!live || session.preview || session.guest) && <Link to="/o/post" className="owner-cta">
          <span>사장님이세요? <span style={{ fontWeight: 500 }}>3분이면 공고를 올려요</span></span>
          <Icon name="chev" size={22} />
        </Link>}
      </div>
      <TabBar items={live && !session.preview && session.role === 'owner' ? ownerTabs : seniorTabs} />
    </div>
  );
}
