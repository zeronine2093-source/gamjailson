import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { mapUrl, workPlace } from '../../domain/place';
import { toKorean } from '../../data/errors';
import { timeRange } from '../../components/ui';
import { won, jobPay } from '../../domain/fees';
import { api, session } from '../../data';
import type { ApplicationStatus } from '../../domain/types';
import { TabBar, dayLabel, seniorTabs, useData } from '../../components/ui';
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
  const nav = useNavigate();
  const [err, setErr] = useState('');
  /** '못 가게 됐어요'를 누른 신청 (확인 단계) */
  const [asking, setAsking] = useState<string>();
  const [done, setDone] = useState<CancelKind>();
  async function accept(id: string, confirmed: boolean) {
    try {
      await api.ackJobChange(id);
      if (confirmed) nav(`/s/work/${id}`);
      else setTick(tick + 1);
    } catch (e) { setErr(toKorean(e as Error)); }
  }
  async function cancel(id: string) {
    try {
      const kind = await api.cancelApplication(id);
      setAsking(undefined);
      setDone(kind);
      setTick(tick + 1);
    } catch (e) { setErr(toKorean(e as Error)); }
  }
  return (
    <div className="phone">
      <div className="top yolk"><div className="row"><h1>내 일정</h1><Bell role="senior" /></div></div>
      <div className="body">
        {!!shifts?.length && <PushCard role="senior" compact />}
        {done && (
          <div className="card" style={{ background: 'var(--leaf-tint)', border: 'none' }}>
            <b>취소했어요 · {CANCEL_COPY[done].title.replace('돼요', '됐어요')}</b>
            <div className="small">사장님께 알려 드렸어요.</div>
          </div>
        )}
        {shifts?.length === 0 && (
          <p className="muted">
            아직 신청한 일이 없어요. <Link to="/s/jobs" style={{ fontWeight: 700, color: 'var(--leaf)' }}>일 찾으러 가기</Link>
          </p>
        )}
        {shifts?.map(({ application: a, view: { job, store, distanceLabel, ownerPhone } }) => {
          const b = badge[a.status];
          const active = a.status === 'confirmed' || a.status === 'checked_in';
          return (
            <div key={a.id} className={`card${active ? ' on' : ''}`}>
              {b && <span className={`pill ${b.cls}`}>{b.text}</span>}
              <h2>{dayLabel(job.date)} {job.start} · {job.task}</h2>
              <div>{store.name}{job.workAddress ? ` · 현장: ${job.workAddress}` : distanceLabel ? ` · ${distanceLabel}` : ''}</div>
              {a.jobChangedAt && (a.status === 'applied' || a.status === 'confirmed') && (
                <div style={{ background: '#fff7df', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <b>📢 사장님이 조건을 바꿨어요</b>
                  <div className="small">바뀐 조건: {dayLabel(job.date)} {timeRange(job.start, job.end)} · 시급 {won(job.hourlyWage)} · 이날 {won(jobPay(job))}</div>
                  {a.status === 'confirmed' && <div className="small muted">계속하시려면 바뀐 계약서에 다시 동의해 주세요. 못 하시면 불이익 없이 취소돼요.</div>}
                  <div className="grid2">
                    <button className="ghost" type="button" style={{ borderColor: 'var(--leaf)', color: 'var(--leaf)' }} onClick={() => accept(a.id, a.status === 'confirmed')}>바뀐 조건으로 할게요</button>
                    <button className="ghost" type="button" onClick={() => cancel(a.id)}>이번엔 못 해요</button>
                  </div>
                </div>
              )}
              {a.status === 'applied' && (
                <div className="row">
                  <span className="small muted">사장님이 확정하면 알려 드려요.</span>
                  <button className="link" type="button" onClick={() => cancel(a.id)}>신청 취소</button>
                </div>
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
                  <Link className="big" to={`/s/work/${a.id}`} style={{ minHeight: 64, fontSize: 24 }}>
                    {a.status === 'confirmed' ? '도착했어요, 출근하기' : '일하는 중 · 퇴근하기'}
                  </Link>
                </>
              )}
              {a.status === 'confirmed' && !a.jobChangedAt && (() => {
                const start = startOf(job.date, job.start);
                if (start <= new Date()) return null;
                if (asking !== a.id) return <button className="link" type="button" onClick={() => { setAsking(a.id); setErr(''); }}>못 가게 됐어요</button>;
                const c = CANCEL_COPY[cancelKind(start)];
                return (
                  <div style={{ background: '#fff7df', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <b>지금 취소하면 {c.title}</b>
                    <div className="small">{c.body}</div>
                    <div className="grid2">
                      <button className="ghost" type="button" onClick={() => setAsking(undefined)}>갈 수 있어요</button>
                      <button className="ghost" type="button" style={{ borderColor: 'var(--rose, #c0392b)', color: 'var(--rose, #c0392b)' }} onClick={() => cancel(a.id)}>취소할게요</button>
                    </div>
                  </div>
                );
              })()}
              {a.status !== 'applied' && <Link to={`/report?t=application&id=${a.id}&r=senior`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700, alignSelf: 'flex-end' }}>문제가 있었나요? 신고하기</Link>}
              {(a.status === 'checked_out' || a.status === 'completed') && (
                <Link className="ghost" to={`/s/done/${a.id}`}>받을 돈·평가 보기</Link>
              )}
            </div>
          );
        })}
        {err && <p role="alert" className="err">{err}</p>}
        <div className="card small" style={{ border: 'none' }}>
          일하는 전날 저녁과 1시간 전에 알림을 드려요. 못 가게 되면 미리 취소해 주세요. 24시간 전까지는 기록이 남지 않아요.
        </div>
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
