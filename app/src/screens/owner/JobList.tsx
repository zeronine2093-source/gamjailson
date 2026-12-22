import { isToss } from '../../platform';
import { Link } from 'react-router-dom';
import { api, live, session } from '../../data';
import { PLAN_LABEL } from '../../domain/disclosure';
import { REGULAR_MIN_SHIFTS, confirmModeLabel, type ConfirmSettings } from '../../domain/confirm';
import { useEffect, useState } from 'react';
import { BIZ_STATUS_LABEL } from '../../domain/bizno';
import type { Job, JobSeries, Store } from '../../domain/types';
import { startOf } from '../../domain/cancel';
import { MARKETS } from '../../domain/markets';
import { addDays, weekdaysLabel } from '../../domain/series';
import { today } from '../../data/seed';
import { Skeleton, TabBar, dayLabel, ownerTabs, timeRange, useData, useOnce } from '../../components/ui';
import { Bell } from '../../components/Notify';
import { CoupangBanner } from '../../components/CoupangBanner';

export default function JobList() {
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const counts = useData(() => api.jobCounts(session.storeId), []);
  const plan = useData(() => api.ownerPlan(session.storeId), []);
  const loaded = useData(() => api.confirmSettings(session.storeId), []);
  const [cs, setCs] = useState<ConfirmSettings | null>(null);
  useEffect(() => { if (loaded) setCs(loaded); }, [loaded]);
  function toggle(k: keyof ConfirmSettings) {
    if (!cs) return;
    const next = { ...cs, [k]: !cs[k] };
    setCs(next);
    api.setConfirmSettings(session.storeId, next).catch((e) => { setCs(cs); throw e; });
  }
  const [store, setStore] = useState<Store>();
  const loadedStore = useData(() => api.storeInfo(session.storeId), []);
  useEffect(() => { if (loadedStore) setStore(loadedStore); }, [loadedStore]);
  const [series, setSeries] = useState<JobSeries[]>();
  const loadedSeries = useData(() => api.ownerSeries(session.storeId), []);
  useEffect(() => { if (loadedSeries) setSeries(loadedSeries); }, [loadedSeries]);
  /** '멈추기'를 누른 반복 공고 (확인 단계). 멈추면 다시 켤 수 없어요 */
  const [stopping, setStopping] = useState<string>();
  const [busy, once] = useOnce();
  async function stop(id: string) {
    await api.stopSeries(id);
    setStopping(undefined);
    setSeries(await api.ownerSeries(session.storeId));
  }
  async function pickMarket(id: string) {
    if (!store) return;
    setStore({ ...store, marketId: id || undefined });
    await api.setMarket(session.storeId, id || null).catch((e) => { setStore(store); throw e; });
  }
  async function toggleFive() {
    if (!store) return;
    const v = !store.fivePlus;
    setStore({ ...store, fivePlus: v });
    await api.setFivePlus(session.storeId, v).catch((e) => { setStore(store); throw e; });
  }
  const begun = (j: Job) => startOf(j.date, j.start) <= new Date(); // 시작하면 더는 신청을 못 받아요
  const [showLater, setShowLater] = useState(false);
  const demo = !isToss && (!live || session.preview); // 예시 데이터에서만 시험용 버튼을 보여요
  const t0 = today();
  const weekLater = addDays(t0, 7);
  const ahead = jobs?.filter((j) => j.status !== 'closed' && j.date >= t0);
  // 반복 공고는 이번 주 것만 펼쳐요. 지원자나 확정한 분이 있으면 뒤 날짜라도 꼭 보여요
  const folded = (j: Job) => !!j.seriesId && j.date > weekLater && !counts?.[j.id]?.applied && !counts?.[j.id]?.confirmed;
  const laterCount = counts ? ahead?.filter(folded).length ?? 0 : 0;
  const upcoming = ahead?.filter((j) => showLater || !folded(j)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const past = jobs?.filter((j) => j.date < t0 || j.status === 'closed').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 5);
  return (
    <div className="phone owner">
      <div className="top dusk"><div className="row"><h1 style={{ fontSize: 30 }}>내 공고</h1><Bell role="owner" light /></div></div>
      <div className="body">
        {!upcoming && <Skeleton rows={2} />}
        {upcoming?.length === 0 && !laterCount && <div className="empty"><b style={{ color: 'var(--ink)' }}>지금 올려 둔 공고가 없어요</b><Link to="/o/post" className="big dusk">일손 구하기</Link></div>}
        {series && series.length > 0 && (
          <div className="card" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 20 }}>매주 반복 공고</h2>
            {series.map((sr) => (
              <div key={sr.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="row">
                <span><b>매주 {weekdaysLabel(sr.weekdays)} · {sr.task}</b><span className="small muted" style={{ display: 'block' }}>{timeRange(sr.start, sr.end)} · {sr.headcount}명 · {dayLabel(sr.until)}까지</span></span>
                {stopping !== sr.id && <button className="link" type="button" onClick={() => setStopping(sr.id)}>멈추기</button>}
              </div>
              {stopping === sr.id && (
                <div role="alert" style={{ background: 'var(--sun-tint)', borderRadius: 16, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <b>이 반복 공고를 멈출까요?</b>
                  <div className="small">새 공고가 더는 올라가지 않아요. 다시 시작하려면 공고를 새로 올려야 해요.</div>
                  <div className="grid2">
                    <button className="ghost" type="button" onClick={() => setStopping(undefined)}>계속 둘게요</button>
                    <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--err)', color: 'var(--err)' }} onClick={() => once(() => stop(sr.id))}>멈출게요</button>
                  </div>
                </div>
              )}
              </div>
            ))}
            <div className="small muted">멈춰도 이미 올라간 공고는 그대로 있어요. 필요 없는 날은 그 공고를 열어 내려 주세요.</div>
          </div>
        )}
        {upcoming?.map((j) => (
          <div key={j.id} className="card" style={{ gap: 6 }}>
            <Link to={`/o/jobs/${j.id}`} style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="row"><h2 style={{ fontSize: 22 }}>{j.task} {j.headcount}명</h2><span className={`pill ${j.status === 'filled' ? 'green' : begun(j) ? 'gray' : 'orange'}`}>{j.status === 'filled' ? '확정 완료' : begun(j) ? '모집 끝' : '모집 중'}</span></div>
              <div>{dayLabel(j.date)} {timeRange(j.start, j.end)}</div>
              {counts && (() => {
                const c = counts[j.id];
                const waiting = !!c?.applied && j.status !== 'filled' && !begun(j); // 고를 수 있을 때만 재촉해요
                return (
                  <div className="small" style={{ fontWeight: 700, color: waiting ? 'var(--main)' : 'var(--soft)' }}>
                    {[
                      waiting ? `지원자 ${c.applied}명이 기다려요` : j.status !== 'filled' && !begun(j) && (c?.confirmed ? '새 지원자가 없어요' : '아직 지원자가 없어요'),
                      c?.confirmed ? `확정 ${c.confirmed}/${j.headcount}명` : begun(j) && '확정한 분이 없어요',
                    ].filter(Boolean).join(' · ')}
                  </div>
                );
              })()}
              <div className="pills">
                {j.seriesId && <span className="pill violet">매주 반복</span>}
                {j.priorityUntil && j.priorityUntil > new Date().toISOString() && <span className="pill sky">단골 먼저 공개 중</span>}
              </div>
            </Link>
            <Link to={`/o/post?copy=${j.id}`} className="small tap" style={{ color: 'var(--owner)', fontWeight: 700, alignSelf: 'flex-end' }}>복사해서 다시 올리기</Link>
          </div>
        ))}
        {(laterCount > 0 || showLater) && <button className="link" type="button" aria-expanded={showLater} onClick={() => setShowLater(!showLater)}>{showLater ? '뒤 날짜 접기' : `일주일 뒤에 올라간 ${laterCount}건도 보기`}</button>}
        {past && past.length > 0 && (
          <div className="card" style={{ gap: 6 }}>
            <h2 style={{ fontSize: 20 }}>지난 공고</h2>
            {past.map((j) => (
              <div key={j.id} className="row fold" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
                <Link to={`/o/jobs/${j.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><b>{j.task} {j.headcount}명</b><span className="small muted" style={{ display: 'block' }}>{dayLabel(j.date)} {timeRange(j.start, j.end)}{j.status === 'closed' && j.date >= t0 ? ' · 내린 공고' : ''}</span></Link>
                <Link to={`/o/post?copy=${j.id}`} className="small tap" style={{ color: 'var(--owner)', fontWeight: 700, whiteSpace: 'nowrap' }}>다시 올리기</Link>
              </div>
            ))}
          </div>
        )}
        <div className="card" style={{ gap: 10 }}>
          <div className="row fold"><h2 style={{ fontSize: 20 }}>확정 방식</h2><span className="pill sky">{cs ? confirmModeLabel(cs) : '…'}</span></div>
          <div className="small muted">기본은 사장님이 지원자를 보고 골라서 확정해요. 아래를 켜면 앱이 바로 확정해요.</div>
          <label className="switch-row">
            <span><b>선착순 바로 확정</b><span className="small muted" style={{ display: 'block' }}>먼저 지원한 분부터 모집 인원만큼 바로 확정</span></span>
            <input type="checkbox" checked={!!cs?.autoFirst} onChange={() => toggle('autoFirst')} />
          </label>
          <label className="switch-row">
            <span><b>단골 일손 바로 확정</b><span className="small muted" style={{ display: 'block' }}>우리 가게에서 {REGULAR_MIN_SHIFTS}번 이상 일한 분은 바로 확정</span></span>
            <input type="checkbox" checked={!!cs?.autoRegulars} onChange={() => toggle('autoRegulars')} />
          </label>
        </div>
        <div className="card" style={{ gap: 10 }}>
          <div className="row"><h2 style={{ fontSize: 20 }}>가게 정보</h2>{store?.bizStatus && <span className={`pill ${store.bizStatus === 'verified' ? 'green' : store.bizStatus === 'rejected' ? 'rose' : 'sun'}`}>{BIZ_STATUS_LABEL[store.bizStatus]}</span>}</div>
          <div><b>{store?.name}</b><div className="small muted">{store?.address}</div></div>
          <Link to="/o/store" className="ghost">가게 정보 고치기</Link>
          {store?.bizStatus === 'rejected' && <p className="err small" style={{ margin: 0 }}>사업자등록번호를 확인하지 못했어요. 가게 정보 고치기에서 번호를 다시 적어 주세요.</p>}
          {store?.bizStatus === 'pending' && <div className="small muted">하루일손이 국세청 기준으로 사업자 상태를 확인하고 있어요. 확인되면 공고에 '사업자 확인' 표시가 붙어요.</div>}
          <label className="field" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>속한 시장·상가 <span className="small muted" style={{ fontWeight: 400 }}>(같은 시장 일손을 함께 써요)</span>
            <select value={store?.marketId ?? ''} onChange={(e) => pickMarket(e.target.value)}>
              <option value="">없음</option>
              {(['대구', '서울'] as const).map((c) => <optgroup key={c} label={c}>{MARKETS.filter((m) => m.city === c).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="switch-row">
            <span><b>직원 5명 이상</b><span className="small muted" style={{ display: 'block' }}>켜면 새 공고부터 밤·8시간 넘는 근무에 50% 가산수당이 붙어요</span></span>
            <input type="checkbox" checked={!!store?.fivePlus} onChange={toggleFive} />
          </label>
        </div>
        {demo && <div className="card" style={{ border: '2px dashed var(--line)' }}>
          <b>지금 요금제: {plan ? PLAN_LABEL[plan] : '…'}</b>
          <div className="small muted">플러스는 지원자의 출근율·지각·업무별 평가까지 보여요. (요금은 사전 신청 응답을 보고 정해요)</div>
          <button className="ghost" type="button" onClick={() => api.setOwnerPlan(session.storeId, plan === 'plus' ? 'basic' : 'plus')}>
            {plan === 'plus' ? '기본으로 바꿔 보기 (시험용)' : '플러스로 바꿔 보기 (시험용)'}
          </button>
        </div>}
        <CoupangBanner where="owner-jobs" />
        {demo && <Link to="/s/jobs" className="small" style={{ color: 'var(--main)', fontWeight: 700 }}>일하는 분 화면으로 바꿔 보기 (시험용)</Link>}
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
