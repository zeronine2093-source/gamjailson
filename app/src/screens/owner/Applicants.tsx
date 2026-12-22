import { isToss } from '../../platform';
import { toKorean } from '../../data/errors';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ShareJob from '../../components/ShareJob';
import { workPlace } from '../../domain/place';
import { api, live, session } from '../../data';
import { recordLines } from '../../domain/disclosure';
import { OWNER_CANCEL_COPY, cancelKind, startOf } from '../../domain/cancel';
import { today } from '../../data/seed';
import { Back, Skeleton, dayLabel, timeRange, useData, useOnce } from '../../components/ui';

const ON_LABEL: Record<string, string> = { checked_in: '출근하셨어요', checked_out: '퇴근하셨어요', completed: '일을 마쳤어요', no_show: '안 오셨어요 (노쇼)' };

export default function Applicants() {
  const { id = '' } = useParams();
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const list = useData(() => api.applicants(id), [id]);
  const [err, setErr] = useState('');
  const [asking, setAsking] = useState<string>();
  const [closing, setClosing] = useState(false);
  const [busy, once] = useOnce();
  const nav = useNavigate();
  const posted = !!(useLocation().state as { posted?: boolean } | null)?.posted;
  const store = useData(() => api.storeInfo(session.storeId), []);
  const job = jobs?.find((j) => j.id === id);
  // 확정한 분, 그다음 우리 가게·같은 시장에서 일해 본 분을 위로
  const sorted = list ? [...list].sort((a, b) => Number(b.application.status !== 'applied') - Number(a.application.status !== 'applied') || ((b.storeShifts ?? 0) * 100 + (b.marketShifts ?? 0)) - ((a.storeShifts ?? 0) * 100 + (a.marketShifts ?? 0))) : list;
  if (jobs && !job) return <div className="phone owner"><div className="body"><Back to="/o/jobs">내 공고</Back><p>공고를 찾을 수 없어요.</p></div></div>;
  if (!job || !list) return <div className="phone owner"><div className="body"><Skeleton /></div></div>;
  const confirmed = list.filter((x) => x.application.status !== 'applied').length;
  const full = confirmed >= job.headcount;
  const closed = job.status === 'closed';
  const over = startOf(job.date, job.start) <= new Date();
  const working = job.date === today() && confirmed > 0;
  const basic = list[0]?.record.plan === 'basic';

  return (
    <div className="phone owner">
      <div className="top dusk">
        <Back to="/o/jobs">내 공고</Back>
        <h1 style={{ fontSize: 26 }}>{dayLabel(job.date)} {job.task}</h1>
        <div style={{ opacity: 0.92 }}>{timeRange(job.start, job.end)} · {job.headcount}명 구함 · 지원 {list.length}명</div>
        {closed ? <div className="pill" style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,.22)', color: '#fff', padding: '6px 14px' }}>내린 공고예요</div>
          : !over && <Link to={`/o/jobs/${job.id}/edit`} className="pill tap" style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,.22)', color: '#fff', padding: '6px 14px' }}>공고 고치기</Link>}
      </div>
      <div className="body">
        {list.length === 0 && !closed && !over && (
          <div className="card">
            <h2 style={{ fontSize: 20 }}>{posted ? '공고를 올렸어요' : '아직 지원한 분이 없어요'}</h2>
            <div className="small muted">지원이 오면 알림함에 알려 드려요.{isToss ? '' : ' 단골이나 동네 단톡방에 알리면 더 빨리 구할 수 있어요.'}</div>
            {store && <ShareJob owner job={job} storeName={store.name} address={workPlace(job, store).address} label="카톡·문자로 공고 알리기" />}
          </div>
        )}
        {list.length === 0 && (closed || over) && <p className="muted">지원한 분이 없었어요.</p>}
        {sorted!.map(({ application: a, senior, record, marketShifts, storeShifts }) => {
          const on = a.status !== 'applied';
          return (
            <div key={a.id} className={`card${on ? ' on' : ''}`} style={full && !on ? { background: 'var(--bg)', boxShadow: 'none' } : undefined}>
              <div className="row" style={{ alignItems: 'baseline' }}>
                <h2 style={{ fontSize: 23 }}>{senior.name} 님</h2>
                <span className="small muted" style={{ fontWeight: 700 }}>{a.jobChangedAt && <span className="pill sun" style={{ marginRight: 6 }}>바뀐 조건 확인 중</span>}<span style={{ whiteSpace: 'nowrap' }}>{senior.ageBand}</span></span>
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
                    <span>{ON_LABEL[a.status] ?? '확정했어요'}{senior.phone && <> · <a href={`tel:${senior.phone}`} style={{ whiteSpace: 'nowrap' }}>{senior.phone}</a></>}</span>
                    {a.status === 'confirmed' && asking !== a.id && <button className="link" type="button" onClick={() => setAsking(a.id)}>취소</button>}
                  </div>
                  {a.status === 'confirmed' && asking === a.id && (
                    <div style={{ background: 'var(--sun-tint)', borderRadius: 16, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <b>확정을 취소할까요?</b>
                      <div className="small">{OWNER_CANCEL_COPY[cancelKind(startOf(job.date, job.start))]}</div>
                      <div className="grid2">
                        <button className="ghost" type="button" onClick={() => setAsking(undefined)}>그대로 둘게요</button>
                        <button className="ghost" type="button" style={{ borderColor: 'var(--owner)', color: 'var(--owner)' }}
                          disabled={busy} onClick={() => once(() => api.unconfirm(a.id).then(() => { setAsking(undefined); setErr(''); }, (e: Error) => setErr(toKorean(e))))}>취소할게요</button>
                      </div>
                    </div>
                  )}
                  <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700, alignSelf: 'flex-end' }}>문제가 있었나요? 신고하기</Link>
                </>
              ) : (
                !full && !closed && !over && (
                  <button className="ghost" type="button" style={{ borderColor: 'var(--owner)', color: 'var(--owner)', fontSize: 19, fontWeight: 800 }}
                    disabled={busy} onClick={() => once(() => api.confirm(a.id).then(() => setErr(''), (e: Error) => setErr(toKorean(e))))}>
                    이분으로 확정
                  </button>
                )
              )}
              {!on && full && !closed && !over && <div className="small" style={{ fontWeight: 700 }}>자리가 다 찼어요. 확정을 취소하거나 모집 인원을 늘리면 고를 수 있어요.</div>}
            </div>
          );
        })}
        {!closed && !over && confirmed === 0 && (closing ? (
          <div className="card" style={{ background: 'var(--sun-tint)', border: 'none' }}>
            <b>이 공고를 내릴까요?</b>
            <div className="small">더는 지원을 받지 않아요.{list.length > 0 ? ` 신청한 ${list.length}명의 내 일정에도 '내려간 공고'로 표시돼요.` : ''} 필요하면 복사해서 다시 올릴 수 있어요.</div>
            <div className="grid2">
              <button className="ghost" type="button" onClick={() => setClosing(false)}>그대로 둘게요</button>
              <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--err)', color: 'var(--err)' }}
                onClick={() => once(() => api.closeJob(job.id).then(() => nav('/o/jobs', { replace: true }), (e: Error) => { setClosing(false); setErr(toKorean(e)); }))}>내릴게요</button>
            </div>
          </div>
        ) : <button className="link" type="button" onClick={() => setClosing(true)}>공고 내리기</button>)}
        <p className="small muted" style={{ margin: 0 }}>연락처는 확정한 분만 보여요. 평가는 누가 남겼는지 모르게 모아서 보여 드려요.</p>
        {basic && !isToss && (!live || session.preview) && <p className="small" style={{ margin: 0 }}><Link to="/o/jobs" style={{ color: 'var(--owner)', fontWeight: 700 }}>플러스 구독</Link>하면 출근율·지각·업무별 평가도 볼 수 있어요.</p>}
      </div>
      {(err || working) && (
        <div className="foot">
          {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
          {working && <Link className="big dusk" to="/o/today" style={{ minHeight: 60, fontSize: 24 }}>오늘 근무 보기</Link>}
        </div>
      )}
    </div>
  );
}
