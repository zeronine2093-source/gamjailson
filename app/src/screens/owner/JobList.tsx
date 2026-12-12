import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { PLAN_LABEL } from '../../domain/disclosure';
import { REGULAR_MIN_SHIFTS, confirmModeLabel, type ConfirmSettings } from '../../domain/confirm';
import { useEffect, useState } from 'react';
import { BIZ_STATUS_LABEL } from '../../domain/bizno';
import type { Store } from '../../domain/types';
import { TabBar, dayLabel, ownerTabs, timeRange, useData } from '../../components/ui';

export default function JobList() {
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const plan = useData(() => api.ownerPlan(session.storeId), []);
  const loaded = useData(() => api.confirmSettings(session.storeId), []);
  const [cs, setCs] = useState<ConfirmSettings | null>(null);
  useEffect(() => { if (loaded) setCs(loaded); }, [loaded]);
  function toggle(k: keyof ConfirmSettings) {
    if (!cs) return;
    const next = { ...cs, [k]: !cs[k] };
    setCs(next);
    api.setConfirmSettings(session.storeId, next).catch(() => setCs(cs));
  }
  const [store, setStore] = useState<Store>();
  useEffect(() => { api.storeInfo(session.storeId).then(setStore); }, []);
  async function toggleFive() {
    if (!store) return;
    const v = !store.fivePlus;
    setStore({ ...store, fivePlus: v });
    await api.setFivePlus(session.storeId, v).catch(() => setStore(store));
  }
  const upcoming = jobs?.filter((j) => j.status !== 'closed').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return (
    <div className="phone owner">
      <div className="top brown"><h1 style={{ fontSize: 30 }}>내 공고</h1></div>
      <div className="body">
        {upcoming?.length === 0 && <p className="muted">올린 공고가 없어요.</p>}
        {upcoming?.map((j) => (
          <Link key={j.id} to={`/o/jobs/${j.id}`} className="card">
            <div className="row"><h2 style={{ fontSize: 22 }}>{j.task} {j.headcount}명</h2><span className={`pill ${j.status === 'filled' ? 'green' : 'orange'}`}>{j.status === 'filled' ? '확정 완료' : '모집 중'}</span></div>
            <div>{dayLabel(j.date)} {timeRange(j.start, j.end)}</div>
          </Link>
        ))}
        <div className="card" style={{ gap: 10 }}>
          <div className="row"><h2 style={{ fontSize: 20 }}>확정 방식</h2><span className="pill sky">{cs ? confirmModeLabel(cs) : '…'}</span></div>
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
          <div className="row"><h2 style={{ fontSize: 20 }}>가게 정보</h2>{store?.bizStatus && <span className={`pill ${store.bizStatus === 'verified' ? 'green' : store.bizStatus === 'rejected' ? 'rose' : 'yolk'}`}>{BIZ_STATUS_LABEL[store.bizStatus]}</span>}</div>
          {store?.bizStatus === 'pending' && <div className="small muted">감자일손이 국세청 기준으로 사업자 상태를 확인하고 있어요. 확인되면 공고에 '사업자 확인' 표시가 붙어요.</div>}
          <label className="switch-row">
            <span><b>직원 5명 이상</b><span className="small muted" style={{ display: 'block' }}>켜면 새 공고부터 밤·8시간 넘는 근무에 50% 가산수당이 붙어요</span></span>
            <input type="checkbox" checked={!!store?.fivePlus} onChange={toggleFive} />
          </label>
        </div>
        <div className="card" style={{ border: '2px dashed var(--line)' }}>
          <b>지금 요금제: {plan ? PLAN_LABEL[plan] : '…'}</b>
          <div className="small muted">플러스는 지원자의 출근율·지각·업무별 평가까지 보여요. (요금은 사전 신청 응답을 보고 정해요)</div>
          <button className="ghost" type="button" onClick={() => api.setOwnerPlan(session.storeId, plan === 'plus' ? 'basic' : 'plus')}>
            {plan === 'plus' ? '기본으로 바꿔 보기 (시험용)' : '플러스로 바꿔 보기 (시험용)'}
          </button>
        </div>
        <Link to="/s/jobs" className="small" style={{ color: 'var(--leaf)', fontWeight: 700 }}>일하는 분 화면으로 바꿔 보기 (시험용)</Link>
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
