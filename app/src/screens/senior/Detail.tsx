import { DayBar, DayScene } from '../../components/Brand';
import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import type { Application } from '../../domain/types';
import { toKorean } from '../../data/errors';
import { chainCandidates, overlaps } from '../../domain/chain';
import { marketName } from '../../domain/markets';
import { kstDate, kstTime } from '../../domain/kst';
import { startOf } from '../../domain/cancel';
import { breakMinutes } from '../../domain/documents';
import { savedPosition } from '../../data/position';
import { distanceText, mapUrl, workPlace } from '../../domain/place';
import { api, live, needsLogin, session } from '../../data';
import { jobPay, minutesBetween, payBreakdown, won } from '../../domain/fees';
import { getPayout } from '../../payment';
import ShareJob from '../../components/ShareJob';
import { useSteps } from '../../components/useSteps';
import { PushCard } from '../../components/Notify';
import { Back, Icon, Loading, TaskIcon, dayLabel, hoursLabel, jobBadges, timeRange, useData } from '../../components/ui';

/** 공고마다 새로 시작해요: 이어서 일하기로 넘어갈 때 앞 공고의 확인 체크·한마디가 남지 않게 */
export default function Detail() {
  const { id = '' } = useParams();
  return <JobDetail key={id} id={id} />;
}

function JobDetail({ id }: { id: string }) {
  const nav = useNavigate();
  const v = useData(() => api.getJob(session.seniorId, id).then((x) => x ?? null), [id]);
  const { step, go, back } = useSteps<'view' | 'check' | 'done'>('view');
  const [checks, setChecks] = useState([false, false, false]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<Application | null>(null);
  const sameDay = useData(() => (v ? api.listJobs(session.seniorId, v.job.date, v.job.date) : Promise.resolve([])), [v?.job.id]);
  const mine = useData(() => (session.guest || session.role === 'owner' ? Promise.resolve([]) : api.myShifts(session.seniorId)), []);
  // 끝까지 적고 나서야 '안 된다'고 하지 않게, 신청 버튼 앞에서 미리 알려요
  const plain = session.guest || session.role === 'owner';
  const gone = useData(() => (plain || !v ? Promise.resolve(false) : api.wasCancelled(session.seniorId, id)), [v?.job.id]);
  const pen = useData(() => (plain ? Promise.resolve(undefined) : api.myPenalty(session.seniorId)), []);
  const blocked = pen?.suspendedUntil ?? pen?.blockedUntil;
  const isOwner = live && !session.preview && session.role === 'owner';
  if (v === undefined) return <Loading />;
  if (v === null) return (
    <div className="phone">
      <div className="body empty" style={{ justifyContent: 'center' }}>
        <DayScene small />
        <h1 style={{ fontSize: 24 }}>공고를 찾을 수 없어요</h1>
        <div className="muted">내려갔거나 주소가 바뀐 공고예요.</div>
        <Link className="big" to="/s/jobs">다른 일 찾아보기</Link>
      </div>
    </div>
  );
  const { job, store, storeLine, ownerLateCancels } = v;
  const distanceLabel = distanceText(v, savedPosition());
  const min = minutesBetween(job.start, job.end);
  const applied = mine?.some((s) => s.application.jobId === job.id);
  const clash = mine?.find((s) => s.view.job.id !== job.id && ['applied', 'confirmed', 'checked_in'].includes(s.application.status) && s.view.job.status !== 'closed' && overlaps(s.view.job, job));
  const clashFixed = !!clash && clash.application.status !== 'applied';
  const breakMin = breakMinutes(min);
  const shut = startOf(job.date, job.start) <= new Date() ? (job.date < kstDate() ? '이미 지난 일이에요' : '이미 시작한 일이에요') : job.status === 'closed' ? '내려간 공고예요' : job.status === 'filled' ? '모집이 끝났어요' : '';
  const badges = jobBadges(job);
  const place = workPlace(job, store);
  const pay = payBreakdown(job.hourlyWage, job.start, job.end, job.fivePlus);

  const chain = sameDay ? chainCandidates(v, sameDay).filter((c) => startOf(c.job.date, c.job.start) > new Date()) : [];
  const mkt = marketName(store.marketId);
  const chainCard = chain.length > 0 && (
    <div className="card" style={{ gap: 8, textAlign: 'left', width: '100%' }}>
      <h2 style={{ fontSize: 18 }}>같은 날 {mkt}에서 이어서 일하기</h2>
      <div className="small muted">끝나고 가까운 가게에서 한 번 더 일할 수 있어요.</div>
      {chain.map((c) => (
        <a key={c.job.id} href={`#/s/jobs/${c.job.id}`} className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          <span><b>{timeRange(c.job.start, c.job.end)} · {c.job.task}</b><span className="small muted" style={{ display: 'block' }}>{c.store.name}</span></span>
          <b style={{ color: 'var(--leaf)' }}>{won(jobPay(c.job))}</b>
        </a>
      ))}
    </div>
  );
  const auto = store.autoFirst ? '선착순 바로 확정' : store.autoRegulars ? '단골은 바로 확정' : '';

  function start() {
    if (needsLogin(`/s/jobs/${job.id}`)) {
      nav('/');
      return;
    }
    go('check');
  }

  async function submit() {
    setBusy(true);
    setErr('');
    try {
      setResult(await api.apply(session.seniorId, job.id, msg.trim() || undefined));
      go('done', true);
    } catch (e) {
      setErr(toKorean(e as Error));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done' && result) {
    const ok = result.status === 'confirmed';
    return (
      <div className="phone">
        <div className="body">
          <div className="celebrate">
            <div className="big-emoji">{ok ? '🎉' : '📮'}</div>
            <h1 style={{ fontSize: 28 }}>{ok ? '확정됐어요!' : '신청했어요'}</h1>
            <div style={{ fontSize: 18 }}>{dayLabel(job.date)} {timeRange(job.start, job.end)}<br /><b>{store.name}</b> · {job.task}</div>
            <div className="muted">{ok ? '사장님 연락처와 근로계약서는 내 일정에서 볼 수 있어요. 출근 전에 계약서에 동의해 주세요.' : '사장님이 지원자를 보고 고르면 바로 알려 드려요. 그동안 다른 일도 둘러보세요.'}</div>
          </div>
          <PushCard role="senior" compact />
          {chainCard}
        </div>
        <div className="foot">
          <button className="big" type="button" onClick={() => nav('/s/shifts')}>내 일정 보기</button>
          <button className="ghost" type="button" onClick={() => nav('/s/jobs')}>다른 일 더 보기</button>
        </div>
      </div>
    );
  }

  if (step === 'check') {
    const items = [
      `${dayLabel(job.date)} ${timeRange(job.start, job.end)}에 갈 수 있어요`,
      `일하는 곳(${place.address})을 확인했어요`,
      `하는 일(${job.task})을 확인했어요`,
    ];
    const examples = ['시간 꼭 지킬게요', '비슷한 일 해 봤어요', '처음이지만 열심히 할게요', '집이 가까워요'];
    return (
      <div className="phone">
        <div className="top white" style={{ paddingTop: 14, gap: 8 }}>
          <button className="link" type="button" onClick={() => back('view')} style={{ alignSelf: 'flex-start' }}>‹ 공고로 돌아가기</button>
          <h1 style={{ fontSize: 24 }}>신청 전에 확인해 주세요</h1>
          <div className="muted">{store.name} · {job.task}</div>
        </div>
        <div className="body">
          {items.map((t, i) => (
            <label key={i} className={`check-row${checks[i] ? ' on' : ''}`}>
              <input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((c, k) => (k === i ? !c : c)))} />
              <span>{t}</span>
            </label>
          ))}
          <div className="card" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 18 }}>사장님께 한마디 <span className="small muted">(안 써도 돼요)</span></h2>
            <div className="pills">{examples.map((e) => <button key={e} type="button" className="cat" style={{ minHeight: 44, padding: '0 12px' }} aria-pressed={msg === e} onClick={() => setMsg(e)}>{e}</button>)}</div>
            <textarea aria-label="사장님께 한마디" value={msg} maxLength={200} rows={3} placeholder="직접 써도 돼요" onChange={(e) => setMsg(e.target.value)} style={{ width: '100%', fontSize: 17, padding: 10, borderRadius: 12, border: '1.5px solid var(--line)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
          </div>
          {clash && <div className="small" style={{ background: 'var(--sun-tint)', borderRadius: 14, padding: '10px 14px' }}><b>같은 시간에 신청한 일이 또 있어요.</b> {clash.view.store.name} {timeRange(clash.view.job.start, clash.view.job.end)}. 한 곳이 확정되면 다른 곳은 취소해 주세요.</div>}
          {err && <p role="alert" className="err">{err}</p>}
        </div>
        <div className="foot">
          <button className="big" type="button" disabled={busy || checks.includes(false)} onClick={submit}>{busy ? '보내는 중…' : '신청 마치기'}</button>
          <p className="small muted center" style={{ margin: 0 }}>{checks.includes(false) ? '세 가지를 모두 확인하면 신청할 수 있어요' : auto ? `${auto}되는 가게예요` : '사장님이 골라서 확정해요'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="phone">
      <div className="top white" style={{ paddingTop: 14, gap: 12 }}>
        <Back to="/s/jobs">목록</Back>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <TaskIcon task={job.task} size={72} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {(badges.length > 0 || auto || store.bizStatus === 'verified' || mkt) && <div className="pills">{auto && <span className="pill green">{auto}</span>}{store.bizStatus === 'verified' && <span className="pill lgreen">사업자 확인</span>}{mkt && <span className="pill sun">{mkt}</span>}{badges.slice(0, Math.max(1, 3 - [auto, store.bizStatus === 'verified', mkt].filter(Boolean).length)).map((b) => <span key={b.text} className={`pill ${b.cls}`}>{b.text}</span>)}</div>}
            <h1 style={{ fontSize: 32 }}>{job.task}</h1>
            <div className="muted" style={{ fontWeight: 600, fontSize: 16 }}>{store.name} · {store.category}</div>
          </div>
        </div>
      </div>
      <div className="body">
        <div className="grid3">
          <div className="stat sun"><span>받는 돈</span><b>{won(jobPay(job))}</b></div>
          <div className="stat"><span>일하는 시간</span><b>{hoursLabel(min)}</b></div>
          {distanceLabel ? <div className="stat"><span>거리</span><b>{distanceLabel}</b></div> : <div className="stat"><span>모집</span><b>{job.headcount}명</b></div>}
        </div>

        <div className="card" style={{ gap: 12 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--main)' }}><Icon name="clock" size={22} /></span>
            <div><b>{dayLabel(job.date)}</b><div className="muted small">{timeRange(job.start, job.end)}{breakMin ? ` · 쉬는 시간 ${breakMin}분 포함` : ''}</div></div>
          </div>
          <DayBar start={job.start} end={job.end} labels />
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--main)' }}><Icon name="won" size={22} /></span>
            <div><b>시급 {won(job.hourlyWage)}</b><div className="muted small">{getPayout().copy.seniorPayLine}</div></div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--main)' }}><Icon name="pin" size={22} /></span>
            <div style={{ flex: 1 }}>
              {place.site && <div style={{ marginBottom: 4 }}><span className="pill violet">가게가 아닌 현장에서 일해요</span></div>}
              <b>{place.address}</b>
              <div><a href={mapUrl(place, store.name)} target="_blank" rel="noreferrer" className="small tap" style={{ fontWeight: 700, color: 'var(--main)' }}>지도로 길 보기</a></div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ color: 'var(--main)' }}><Icon name="people" size={22} /></span>
            <div><b>{job.headcount}명 모집</b></div>
          </div>
        </div>

        <div className="card" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>하는 일</h2>
          {!!job.todos?.length && <div className="task-chips">{job.todos.map((t) => <span key={t}>{t}</span>)}</div>}
          <div className={job.todos?.length ? 'small muted' : ''}>{job.note || (job.todos?.length ? '' : '가게에서 알려 드려요.')}</div>
          {pay.night + pay.overtime > 0 && <div className="small" style={{ color: 'var(--leaf)', fontWeight: 700 }}>밤·연장 근무 가산 {won(pay.night + pay.overtime)} 포함된 금액이에요</div>}
        </div>

        {chainCard}
        <div className="note-green">
          <b>이 가게에서 일해 본 분들</b>
          <div>{storeLine}</div>
          {!!ownerLateCancels && <div style={{ fontWeight: 700 }}>최근 90일 사장님 늦은 취소 {ownerLateCancels}번</div>}
          <div className="small" style={{ opacity: 0.85 }}>누가 남겼는지 알 수 없게 모아서만 보여 드려요.</div>
        </div>

        <div className="card" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', background: '#fff', boxShadow: 'none' }}>
          <span style={{ color: 'var(--leaf)' }}><Icon name="shield" size={26} /></span>
          <div className="small">근로계약서는 앱이 자동으로 만들어요. 일한 기록도 차곡차곡 쌓여서 다음 일 구할 때 도움이 돼요.</div>
        </div>
        {!shut && <ShareJob job={job} storeName={store.name} address={place.address} label="아는 분께 알려 주기" />}
        {!session.guest && <Link to={`/report?t=job&id=${job.id}&r=senior`} className="small center tap" style={{ justifyContent: 'center', color: 'var(--soft)', fontWeight: 700 }}>이 공고가 이상해요 · 신고하기</Link>}
      </div>
      <div className="foot">
        {isOwner ? (
          <div className="center" role="status" style={{ fontWeight: 700 }}>사장님 계정이라 신청은 할 수 없어요</div>
        ) : applied ? (
          <button className="big" type="button" onClick={() => nav('/s/shifts')}>신청했어요 · 내 일정 보기</button>
        ) : shut ? (
          <>
            <div className="center" role="status" style={{ fontWeight: 800, fontSize: 19 }}>{shut}</div>
            <Link className="big" to="/s/jobs">다른 일 찾아보기</Link>
          </>
        ) : gone ? (
          <>
            <div className="center" role="status" style={{ fontWeight: 700 }}>신청이 취소된 공고라 다시 신청할 수 없어요</div>
            <Link className="big" to="/s/jobs">다른 일 찾아보기</Link>
          </>
        ) : blocked ? (
          <>
            <div className="center" role="status" style={{ fontWeight: 700 }}>{kstTime(blocked)}까지 신청할 수 없어요</div>
            <Link className="big" to="/help?r=senior">이유 보기 · 문의하기</Link>
          </>
        ) : clash && clashFixed ? (
          <>
            <div className="center" role="status" style={{ fontWeight: 700 }}>같은 시간에 확정된 일이 있어요 ({clash.view.store.name} {timeRange(clash.view.job.start, clash.view.job.end)})</div>
            <Link className="big" to="/s/shifts">내 일정 보기</Link>
          </>
        ) : (
          <button className="big" type="button" onClick={start}>
            {session.guest ? '로그인하고 신청하기' : '이 일 할게요'}
          </button>
        )}
        {!isOwner && !shut && !applied && !clashFixed && !gone && !blocked && <p className="small muted center" style={{ margin: 0 }}>{auto ? `${auto}되는 가게예요` : '사장님이 골라서 확정하면 알려 드려요'}</p>}
      </div>
    </div>
  );
}
