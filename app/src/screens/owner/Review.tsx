import { toKorean } from '../../data/errors';
import { kstClock } from '../../domain/kst';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, session } from '../../data';
import { conversionFee } from '../../domain/conversion';
import { FEE_FREE, jobPay, minutesBetween, platformFee, won } from '../../domain/fees';
import type { Rating } from '../../domain/types';
import { getPayout } from '../../payment';
import { Back, Skeleton, clock, hoursLabel, timeRange, useData, useOnce } from '../../components/ui';
import { SHORT_NOTICE_MIN, shortMinutes } from '../../domain/worked';
import { RATINGS } from '../senior/Done';
import { NO_SHOW_AFTER_MIN, canMarkNoShow, startOf } from '../../domain/cancel';

export default function Review() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useData(() => api.getApplication(id), [id]);
  const people = useData(async () => (s ? api.applicants(s.application.jobId) : []), [s?.application.jobId]);
  const [rating, setRating] = useState<Rating>();
  const [err, setErr] = useState('');
  const [paid, setPaid] = useState(false);
  const [busy, once] = useOnce();
  const hires = useData(() => api.hireProposals(session.storeId), []);
  useEffect(() => {
    api.myRating(id, 'owner').then(setRating);
  }, [id]);
  if (!s) return <div className="phone owner"><div className="body"><Skeleton /></div></div>;
  const { application: a, view: { job } } = s;
  const senior = people?.find((p) => p.application.id === a.id)?.senior;
  const payout = getPayout();

  if (a.status === 'confirmed') {
    const start = startOf(job.date, job.start);
    const ready = canMarkNoShow(start);
    const over = startOf(job.date, job.end) <= new Date();
    const at = kstClock(new Date(start.getTime() + NO_SHOW_AFTER_MIN * 60_000));
    return (
      <div className="phone owner">
        <div className="top dusk"><Back to="/o/today">오늘 근무</Back><h1 style={{ fontSize: 26 }}>{over ? `${senior?.name ?? ''} 님, 일하러 오셨나요?` : `${senior?.name ?? ''} 님이 안 오셨나요?`}</h1></div>
        <div className="body">
          {over && (
            <div className="card" style={{ background: 'var(--leaf-tint)', border: 'none' }}>
              <b>오셔서 일하셨어요</b>
              <div className="small">출근 버튼을 못 누르신 것뿐이라면, 공고 시간({job.start} ~ {job.end})대로 일한 것으로 기록하고 마무리해요.</div>
              <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--leaf)', color: 'var(--leaf)' }} onClick={() => once(() => api.markAttended(a.id).then(() => undefined, (e: Error) => setErr(toKorean(e))))}>일하셨어요, 마무리하기</button>
            </div>
          )}
          {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
          <p style={{ margin: 0 }}>{over ? '안 오셨다면' : '먼저 전화해 보시고, 연락이 안 되면'} 아래를 눌러 주세요. 노쇼 기록은 집계로만 남아요.</p>
          {senior?.phone && <a className="ghost" href={`tel:${senior.phone}`}>{senior.name} 님께 전화하기</a>}
          <button className="big dusk" type="button" disabled={!ready || busy} onClick={() => once(async () => { await api.markNoShow(a.id); nav('/o/today'); })}>안 오셨어요 (노쇼)</button>
          {!ready && <p className="small muted" style={{ margin: 0 }}>근무 시작 30분 뒤({at})부터 누를 수 있어요. 길이 막히거나 늦을 수 있으니 조금만 기다려 주세요.</p>}
          <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>다른 문제가 있었나요? 신고하기</Link>
        </div>
      </div>
    );
  }

  if (a.status === 'no_show' || a.status === 'applied') {
    return (
      <div className="phone owner">
        <div className="top dusk"><Back to="/o/today">오늘 근무</Back><h1 style={{ fontSize: 26 }}>{a.status === 'no_show' ? '안 오신 것으로 기록했어요' : '마무리할 근무가 아니에요'}</h1></div>
        <div className="body">
          <p style={{ margin: 0 }}>{a.status === 'no_show' ? '급여를 보내거나 평가할 일은 없어요. 잘못 누르셨다면 바로 알려 주세요.' : '확정한 분이 일한 뒤에 마무리할 수 있어요.'}</p>
          {a.status === 'no_show' && <Link className="ghost" to={`/report?t=application&id=${a.id}&k=inquiry&r=owner`}>잘못 눌렀어요, 알리기</Link>}
          <Link className="big dusk" to={`/o/jobs/${job.id}`}>공고로 가기</Link>
        </div>
      </div>
    );
  }

  const minutes = minutesBetween(job.start, job.end);
  const wage = jobPay(job);
  const fee = FEE_FREE ? 0 : platformFee(wage);
  const monthly = job.hourlyWage * 4 * 22; // 하루 4시간 × 22일 예시
  const convFee = conversionFee(monthly);
  const short = shortMinutes(job, a.checkInAt, a.checkOutAt);
  const finished = a.status === 'completed';
  const hire = hires?.filter((h) => h.seniorId === a.seniorId).pop();
  // 거절하신 뒤 30일이 지나면 다시 제안할 수 있어요
  const canPropose = !!hires && (!hire || (hire.status === 'declined' && Date.now() - new Date(hire.createdAt).getTime() > 30 * 86_400_000));

  async function finish() {
    if (!finished) await api.complete(a.id);
    await api.rate(a.id, 'owner', rating!);
    await payout.settle({ applicationId: a.id, wage, fee, seniorAccountLabel: '' });
    nav('/o/today');
  }

  return (
    <div className="phone owner">
      <div className="top dusk">
        <Back to="/o/today">오늘 근무</Back>
        <h1 style={{ fontSize: 27 }}>{senior?.name} 님 근무 마무리</h1>
      </div>
      <div className="body">
        <div className="card kv" style={{ border: 'none', display: 'grid', gridTemplateColumns: '112px minmax(0,1fr)' }}>
          <span className="muted">공고 시간</span><b>{timeRange(job.start, job.end)} ({hoursLabel(minutes)})</b>
          <span className="muted">출퇴근</span><b>{clock(a.checkInAt)} ~ {clock(a.checkOutAt) || '퇴근 전'}</b>
          <span className="muted">{payout.copy.ownerWageLine}</span><b style={{ color: 'var(--leaf)' }}>{won(wage)}</b>
          <span className="muted">하루일손 이용료</span><b>{FEE_FREE ? '지금은 무료' : won(fee)}</b>
        </div>
        {short > SHORT_NOTICE_MIN && (
          <div className="card" role="status" style={{ background: 'var(--sun-tint)', boxShadow: 'none' }}>
            <b>공고 시간보다 {hoursLabel(short)} 짧게 일하셨어요</b>
            <div className="small">위 급여는 공고 시간대로 계산한 금액이에요. 서류함 자료에도 이 금액으로 적혀요. 실제로 드릴 금액이 다르면 먼저 전화로 서로 확인해 주세요. 잘 모르겠으면 고용노동부 1350에 물어보세요.</div>
          </div>
        )}
        {a.status === 'checked_in' && (
          <div className="card" role="status" style={{ background: 'var(--sun-tint)', boxShadow: 'none' }}>
            <b>아직 퇴근을 누르지 않으셨어요</b>
            <div className="small">일이 정말 끝났는지 확인한 뒤 마무리해 주세요. 마무리하면 되돌릴 수 없어요.</div>
          </div>
        )}
        {payout.method === 'direct' && !finished && (
          <div className="card" style={{ border: 'none' }}>
            <div className="small muted">급여 보낼 계좌</div>
            <b>일하신 분께 계좌를 물어보고 보내 주세요</b>
            {senior?.phone && <a className="ghost" href={`tel:${senior.phone}`}>{senior.name} 님께 전화하기</a>}
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700, minHeight: 44, cursor: 'pointer' }}>
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} style={{ width: 26, height: 26, accentColor: 'var(--main)' }} />
              {payout.copy.ownerDoneAction}
            </label>
          </div>
        )}
        <div className="card" style={{ border: 'none' }}>
          <h2 style={{ fontSize: 21 }}>어떠셨어요?</h2>
          <div className="seg" role="group" aria-label="일하신 분 평가">
            {RATINGS.map((r) => (
              <button key={r.id} type="button" aria-pressed={rating === r.id} onClick={() => setRating(r.id)} style={{ fontSize: 18 }}>{r.label}</button>
            ))}
          </div>
          <div className="small muted">일하신 분은 누가 어떤 평가를 남겼는지 볼 수 없어요.</div>
          <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>문제가 있었나요? 신고하기</Link>
        </div>
        <div className="card" style={{ border: '2px dashed var(--line)' }}>
          <b>계속 함께하고 싶으세요?</b>
          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
            <li>일하신 분께 바로 제안이 가고, 답을 앱에서 받아요</li>
            <li>지금까지의 근무·계약서·급여 기록이 앱에 그대로 남아요</li>
            <li>고령자 고용 지원금이 궁금하면 고객센터로 물어봐 주세요</li>
          </ul>
          <div className="small muted">전환 수수료: {convFee === undefined ? '지금은 받지 않아요' : won(convFee)}</div>
          {hire && <div className="small" role="status" style={{ fontWeight: 700, color: hire.status === 'accepted' ? 'var(--leaf)' : undefined }}>{{ proposed: '제안을 보냈어요. 답을 기다리고 있어요.', accepted: '일하신 분이 좋다고 했어요! 전화로 일하는 날과 급여를 정해 주세요.', declined: '이번에는 어렵다고 하셨어요.' }[hire.status]}</div>}
          {hire?.status === 'accepted' && senior?.phone && <a className="ghost" href={`tel:${senior.phone}`}>{senior.name} 님께 전화하기</a>}
          {canPropose && <button className="ghost" type="button" disabled={busy || !finished} onClick={() => once(async () => { await api.proposeHire(session.storeId, a.seniorId, monthly); })}>정식 채용 제안하기</button>}
          {canPropose && !finished && <div className="small muted">근무 확인을 마치면 제안할 수 있어요.</div>}
        </div>
      </div>
      <div className="foot">
        <button className="big dusk" type="button" disabled={busy || !rating || (!finished && payout.method === 'direct' && !paid)} style={{ minHeight: 60, fontSize: 24 }}
          onClick={() => once(finish)}>
          {busy ? '저장하는 중…' : finished ? '평가 저장' : '확인 완료'}
        </button>
        {(!rating || (!finished && payout.method === 'direct' && !paid)) && <p className="small muted center" role="status" style={{ margin: 0 }}>남은 것: {[!finished && payout.method === 'direct' && !paid && '급여 보냈어요 표시', !rating && '어떠셨는지 고르기'].filter(Boolean).join(', ')}</p>}
      </div>
    </div>
  );
}
