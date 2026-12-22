import { isToss } from '../../platform';
import { toKorean } from '../../data/errors';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, session } from '../../data';
import { recordLines } from '../../domain/disclosure';
import { OWNER_CANCEL_COPY, cancelKind, startOf } from '../../domain/cancel';
import { Back, dayLabel, timeRange, useData } from '../../components/ui';

export default function Applicants() {
  const { id = '' } = useParams();
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const list = useData(() => api.applicants(id), [id]);
  const [err, setErr] = useState('');
  const [asking, setAsking] = useState<string>();
  const job = jobs?.find((j) => j.id === id);
  // 우리 가게·같은 시장에서 일해 본 분을 위로 (확정된 분은 그대로)
  const sorted = list ? [...list].sort((a, b) => ((b.storeShifts ?? 0) * 100 + (b.marketShifts ?? 0)) - ((a.storeShifts ?? 0) * 100 + (a.marketShifts ?? 0))) : list;
  if (jobs && !job) return <div className="phone owner"><div className="body"><Back to="/o/jobs">내 공고</Back><p>공고를 찾을 수 없어요.</p></div></div>;
  if (!job || !list) return <div className="phone owner"><div className="body">불러오는 중…</div></div>;
  const confirmed = list.filter((x) => x.application.status !== 'applied').length;
  const full = confirmed >= job.headcount;
  const basic = list[0]?.record.plan === 'basic';

  return (
    <div className="phone owner">
      <div className="top dusk">
        <Back to="/o/jobs">내 공고</Back>
        <h1 style={{ fontSize: 26 }}>{dayLabel(job.date)} {job.task}</h1>
        <div style={{ opacity: 0.92 }}>{timeRange(job.start, job.end)} · {job.headcount}명 구함 · 지원 {list.length}명</div>
        <Link to={`/o/jobs/${job.id}/edit`} className="pill" style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,.22)', color: '#fff', padding: '6px 14px' }}>공고 고치기</Link>
      </div>
      <div className="body">
        {list.length === 0 && <p className="muted">아직 지원한 분이 없어요. 지원이 오면 문자로 알려 드려요.</p>}
        {sorted!.map(({ application: a, senior, record, marketShifts, storeShifts }) => {
          const on = a.status !== 'applied';
          return (
            <div key={a.id} className={`card${on ? ' on' : ''}`} style={full && !on ? { opacity: 0.55 } : undefined}>
              <div className="row" style={{ alignItems: 'baseline' }}>
                <h2 style={{ fontSize: 23 }}>{senior.name} 님</h2>
                <span className="small muted" style={{ fontWeight: 700 }}>{a.jobChangedAt && <span className="pill sun" style={{ marginRight: 6 }}>바뀐 조건 확인 중</span>}{senior.ageBand}</span>
              </div>
              {((storeShifts ?? 0) > 0 || (marketShifts ?? 0) > 0) && (
                <div className="pills">
                  {(storeShifts ?? 0) > 0 && <span className="pill green">우리 가게 {storeShifts}번</span>}
                  {(marketShifts ?? 0) > 0 && <span className="pill lgreen">이 시장에서 {marketShifts}번 일해 봤어요</span>}
                </div>
              )}
              <div className="small">{senior.experience}</div>
              {a.message && <div className="small" style={{ background: 'var(--sun-tint)', borderRadius: 10, padding: '8px 10px', fontWeight: 600 }}>💬 “{a.message}”</div>}
              {recordLines(record).map((l) => <div key={l} className="small muted">{l}</div>)}
              {on ? (
                <>
                  <div className="row" style={{ background: 'var(--leaf-tint)', borderRadius: 12, padding: '8px 12px', color: 'var(--leaf)', fontWeight: 700 }}>
                    <span>{a.status === 'no_show' ? '안 오셨어요 (노쇼)' : '확정했어요'} · {senior.phone && <a href={`tel:${senior.phone}`}>{senior.phone}</a>}</span>
                    {a.status === 'confirmed' && asking !== a.id && <button className="link" type="button" onClick={() => setAsking(a.id)}>취소</button>}
                  </div>
                  {a.status === 'confirmed' && asking === a.id && (
                    <div style={{ background: 'var(--sun-tint)', borderRadius: 16, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <b>확정을 취소할까요?</b>
                      <div className="small">{OWNER_CANCEL_COPY[cancelKind(startOf(job.date, job.start))]}</div>
                      <div className="grid2">
                        <button className="ghost" type="button" onClick={() => setAsking(undefined)}>그대로 둘게요</button>
                        <button className="ghost" type="button" style={{ borderColor: 'var(--owner)', color: 'var(--owner)' }}
                          onClick={() => api.unconfirm(a.id).then(() => setAsking(undefined)).catch((e: Error) => setErr(toKorean(e)))}>취소할게요</button>
                      </div>
                    </div>
                  )}
                  <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700, alignSelf: 'flex-end' }}>문제가 있었나요? 신고하기</Link>
                </>
              ) : (
                !full && (
                  <button className="ghost" type="button" style={{ borderColor: 'var(--owner)', color: 'var(--owner)', fontSize: 19, fontWeight: 800 }}
                    onClick={() => api.confirm(a.id).catch((e: Error) => setErr(toKorean(e)))}>
                    이분으로 확정
                  </button>
                )
              )}
            </div>
          );
        })}
        {err && <p role="alert" className="err">{err}</p>}
        <p className="small muted" style={{ margin: 0 }}>연락처는 확정한 분만 보여요. 평가는 누가 남겼는지 모르게 모아서 보여 드려요.</p>
        {basic && !isToss && <p className="small" style={{ margin: 0 }}><Link to="/o/jobs" style={{ color: 'var(--owner)', fontWeight: 700 }}>플러스 구독</Link>하면 출근율·지각·업무별 평가도 볼 수 있어요.</p>}
      </div>
      <div className="foot">
        <Link className="big dusk" to="/o/today" style={{ minHeight: 60, fontSize: 24 }}>오늘 근무 보기</Link>
      </div>
    </div>
  );
}
