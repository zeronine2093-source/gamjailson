import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { PLAN_LABEL } from '../../domain/disclosure';
import { TabBar, dayLabel, ownerTabs, timeRange, useData } from '../../components/ui';

export default function JobList() {
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const plan = useData(() => api.ownerPlan(session.storeId), []);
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
