import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { isToss } from '../../platform';
import { mapUrl, workPlace } from '../../domain/place';
import { timeRange } from '../../components/ui';
import { kstDate } from '../../domain/kst';
import { won, jobPay } from '../../domain/fees';
import { api, session } from '../../data';
import type { ApplicationStatus } from '../../domain/types';
import { Skeleton, TabBar, dayLabel, seniorTabs, useData, useOnce } from '../../components/ui';
import { Bell, PushCard } from '../../components/Notify';
import { CANCEL_COPY, cancelKind, startOf, type CancelKind } from '../../domain/cancel';

const badge: Partial<Record<ApplicationStatus, { text: string; cls: string }>> = {
  applied: { text: '확정 기다리는 중', cls: 'orange' },
  confirmed: { text: '확정됐어요', cls: 'green' },
  checked_in: { text: '일하는 중', cls: 'green' },
  checked_out: { text: '사장님 확인 중', cls: 'lgreen' },
  completed: { text: '끝났어요', cls: 'lgreen' },
  no_show: { text: '못 가신 일', cls: 'orange' },
};

export default function Shifts() {
  const [tick, setTick] = useState(0);
  const shifts = useData(() => api.myShifts(session.seniorId), [tick]);
  const history = useData(() => api.myHistory(session.seniorId), [tick]);
  const [all, setAll] = useState(false);
  const nav = useNavigate();
  /** '못 가게 됐어요'를 누른 신청 (확인 단계) */
  const [asking, setAsking] = useState<string>();
  const [done, setDone] = useState<CancelKind>();
  const [busy, once] = useOnce();
  // 실패하면 화면 아래 알림(ErrorToast)으로 보여요. 목록이 길어도 놓치지 않아요
  const accept = (id: string, confirmed: boolean) => once(async () => {
    await api.ackJobChange(id);
    if (confirmed) nav(`/s/work/${id}`);
    else setTick((n) => n + 1);
  });
  const cancel = (id: string, gone = false) => once(async () => {
    const kind = await api.cancelApplication(id);
    setAsking(undefined);
    setDone(gone ? undefined : kind);
    setTick((n) => n + 1);
    if (!gone) window.scrollTo({ top: 0 }); // 취소됐다는 안내가 맨 위에 있어요
  });
  // 어제 일이라도 아직 안 끝났으면 위에, 끝난 일은 아래 '지난 일'로
  const now = shifts?.filter((s) => s.view.job.date >= kstDate() || s.application.status === 'checked_in' || s.application.status === 'confirmed');
  return (
    <div className="phone">
      <div className="top sun"><div className="row"><h1>내 일정</h1><Bell role="senior" /></div></div>
      <div className="body">
        {done && (
          <div className="card" style={{ background: 'var(--leaf-tint)', border: 'none' }}>
            <b>취소했어요 · {CANCEL_COPY[done].title.replace('돼요', '됐어요')}</b>
            <div className="small">사장님께 알려 드렸어요.</div>
          </div>
        )}
        {now?.length === 0 && (
          <p className="muted">
            앞으로 할 일이 없어요. <Link to="/s/jobs" className="tap" style={{ fontWeight: 700, color: 'var(--main)' }}>일 찾으러 가기</Link>
          </p>
        )}
        {!shifts && <Skeleton rows={2} />}
        {now?.map(({ application: a, view: { job, store, distanceLabel, ownerPhone } }) => {
          const b = badge[a.status];
          const gone = a.status === 'applied' && (job.status === 'closed' || startOf(job.date, job.start) <= new Date());
          const missed = a.status === 'confirmed' && startOf(job.date, job.end) <= new Date(); // 끝날 때까지 출근을 안 눌렀어요
          const active = a.status === 'confirmed' || a.status === 'checked_in';
          return (
            <div key={a.id} className={`card${active ? ' on' : ''}`}>
              {b && <span className={`pill ${gone || (a.status === 'applied' && job.status === 'filled') ? 'gray' : b.cls}`}>{gone ? '확정되지 않았어요' : a.status === 'applied' && job.status === 'filled' ? '자리가 다 찼어요' : b.text}</span>}
              <h2>{dayLabel(job.date)} {job.start} · {job.task}</h2>
              <div className="small">{timeRange(job.start, job.end)}{a.status !== 'no_show' && <> · 받을 돈 <b style={{ color: 'var(--leaf)' }}>{won(jobPay(job))}</b></>}</div>
              <div>{store.name}{job.workAddress ? ` · 현장: ${job.workAddress}` : distanceLabel ? ` · ${distanceLabel}` : ''}</div>
              {a.jobChangedAt && (a.status === 'applied' || a.status === 'confirmed') && (
                <div style={{ background: 'var(--sun-tint)', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <b>📢 사장님이 조건을 바꿨어요</b>
                  <div className="small">바뀐 조건: {dayLabel(job.date)} {timeRange(job.start, job.end)} · 시급 {won(job.hourlyWage)} · 이날 {won(jobPay(job))}</div>
                  {a.status === 'confirmed' && <div className="small muted">계속하시려면 바뀐 계약서에 다시 동의해 주세요. 못 하시면 불이익 없이 취소돼요.</div>}
                  <div className="grid2">
                    <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--main)', color: 'var(--main)' }} onClick={() => accept(a.id, a.status === 'confirmed')}>바뀐 조건으로 할게요</button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => cancel(a.id)}>이번엔 못 해요</button>
                  </div>
                </div>
              )}
              {a.status === 'applied' && !gone && job.status === 'filled' && (
                <div className="small">사장님이 다른 분을 확정해서 지금은 자리가 없어요. 빈자리가 나면 확정될 수 있지만, <Link to="/s/jobs" style={{ color: 'var(--main)', fontWeight: 700 }}>다른 일도 찾아보세요</Link></div>
              )}
              {a.status === 'applied' && (job.status === 'closed' || startOf(job.date, job.start) <= new Date()) && (
                <div className="small" style={{ fontWeight: 700 }}>{job.status === 'closed' ? '사장님이 공고를 내렸어요.' : '확정되지 않은 채 시작 시간이 지났어요.'} <Link to="/s/jobs" style={{ color: 'var(--main)' }}>다른 일 찾기</Link></div>
              )}
              {a.status === 'applied' && (
                asking === a.id && !gone ? (
                  <div style={{ background: 'var(--sun-tint)', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <b>신청을 취소할까요?</b>
                    <div className="small">기록은 남지 않아요. 다만 취소한 공고에는 다시 신청할 수 없어요.</div>
                    <div className="grid2">
                      <button className="ghost" type="button" onClick={() => setAsking(undefined)}>그대로 둘게요</button>
                      <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--err)', color: 'var(--err)' }} onClick={() => cancel(a.id)}>취소할게요</button>
                    </div>
                  </div>
                ) : (
                <div className="row">
                  <span className="small muted">{gone ? '' : '사장님이 확정하면 알려 드려요.'}</span>
                  <button className="link" type="button" onClick={() => { if (gone) void cancel(a.id, true); else { setAsking(a.id); } }}>{gone ? '목록에서 지우기' : '신청 취소'}</button>
                </div>
                )
              )}
              {a.status === 'no_show' && (
                <Link className="ghost" to={`/report?t=application&id=${a.id}&k=inquiry&r=senior`}>사정이 있었어요 · 알리기</Link>
              )}
              {active && (
                <>
                  <div className="grid2">
                    {ownerPhone && <a className="ghost" href={`tel:${ownerPhone}`}>사장님 전화</a>}
                    <a className="ghost" href={mapUrl(workPlace(job, store), store.name)} target="_blank" rel="noreferrer">가는 길</a>
                  </div>
                  {a.jobChangedAt && a.status === 'confirmed' && !missed ? null : missed ? <div className="small" style={{ background: 'var(--sun-tint)', borderRadius: 14, padding: '10px 14px' }}><b>출근 기록이 없어요.</b> 일하셨다면 사장님께 전화하고, 아래 신고하기로 알려 주세요.</div>
                  : <Link className="big" to={`/s/work/${a.id}`} style={{ minHeight: 64, fontSize: 24 }}>
                    {a.status === 'checked_in' ? '일하는 중 · 퇴근하기' : !a.contractAgreedAt ? '근로계약서 동의하기' : startOf(job.date, job.start).getTime() - Date.now() > 30 * 60_000 ? '출근 준비 보기' : '도착했어요, 출근하기'}
                  </Link>}
                </>
              )}
              {a.status === 'confirmed' && !a.jobChangedAt && (() => {
                const start = startOf(job.date, job.start);
                if (start <= new Date()) return null;
                if (asking !== a.id) return <button className="link" type="button" onClick={() => { setAsking(a.id); }}>못 가게 됐어요</button>;
                const c = CANCEL_COPY[cancelKind(start)];
                return (
                  <div style={{ background: 'var(--sun-tint)', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <b>지금 취소하면 {c.title}</b>
                    <div className="small">{c.body}</div>
                    <div className="grid2">
                      <button className="ghost" type="button" onClick={() => setAsking(undefined)}>갈 수 있어요</button>
                      <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--err)', color: 'var(--err)' }} onClick={() => cancel(a.id)}>취소할게요</button>
                    </div>
                  </div>
                );
              })()}
              {a.contractAgreedAt && <Link to={`/contract/${a.id}`} className="small tap" style={{ color: 'var(--main)', fontWeight: 700 }}>근로계약서 보기</Link>}
              {a.status !== 'applied' && <Link to={`/report?t=application&id=${a.id}&r=senior`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700, alignSelf: 'flex-end' }}>문제가 있었나요? 신고하기</Link>}
              {(a.status === 'checked_out' || a.status === 'completed') && (
                <Link className="ghost" to={`/s/done/${a.id}`}>받을 돈·평가 보기</Link>
              )}
            </div>
          );
        })}
        {!!history?.length && (
          <div className="card" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 20 }}>지난 일</h2>
            {history.slice(0, all ? undefined : 5).map((h) => (
              <div key={h.applicationId} style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
                <div className="row"><span><b>{h.who} · {h.task}</b><span className="small muted" style={{ display: 'block' }}>{dayLabel(h.date)} {timeRange(h.start, h.end)}</span></span>{h.status === 'no_show' ? <span className="pill orange">못 간 일</span> : <b>{won(h.pay)}</b>}</div>
                <div style={{ display: 'flex', gap: 18 }}>
                  {h.agreedAt && <Link to={`/contract/${h.applicationId}`} className="small tap" style={{ color: 'var(--main)', fontWeight: 700 }}>계약서</Link>}
                  {h.status !== 'no_show' && <Link to={`/s/done/${h.applicationId}`} className="small tap" style={{ color: 'var(--main)', fontWeight: 700 }}>받을 돈·평가</Link>}
                  <Link to={`/report?t=application&id=${h.applicationId}&r=senior`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>신고·문의</Link>
                </div>
              </div>
            ))}
            {!all && history.length > 5 && <button className="link" type="button" onClick={() => setAll(true)}>{history.length - 5}건 더 보기</button>}
          </div>
        )}
        {!!shifts?.length && <PushCard role="senior" compact />}
        <div className="card small" style={{ border: 'none' }}>
          일하는 전날 저녁과 1시간 전에 {isToss ? '하루일손 알림함에 알려 드려요' : '알림을 드려요'}. 못 가게 되면 미리 취소해 주세요. 24시간 전까지는 기록이 남지 않아요.
        </div>
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
