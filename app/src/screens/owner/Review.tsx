import { isToss } from '../../platform';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, session } from '../../data';
import { conversionFee } from '../../domain/conversion';
import { jobPay, minutesBetween, platformFee, won } from '../../domain/fees';
import type { Rating } from '../../domain/types';
import { getPayout } from '../../payment';
import { Back, clock, hoursLabel, useData, useOnce } from '../../components/ui';
import { RATINGS } from '../senior/Done';
import { NO_SHOW_AFTER_MIN, canMarkNoShow, startOf } from '../../domain/cancel';

export default function Review() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useData(() => api.getApplication(id), [id]);
  const people = useData(async () => (s ? api.applicants(s.application.jobId) : []), [s?.application.jobId]);
  const [rating, setRating] = useState<Rating>();
  const [paid, setPaid] = useState(false);
  const [busy, once] = useOnce();
  const [hireSent, setHireSent] = useState(false);
  useEffect(() => {
    api.myRating(id, 'owner').then(setRating);
  }, [id]);
  if (!s) return <div className="phone owner"><div className="body">불러오는 중…</div></div>;
  const { application: a, view: { job } } = s;
  const senior = people?.find((p) => p.application.id === a.id)?.senior;
  const payout = getPayout();

  if (a.status === 'confirmed') {
    const start = startOf(job.date, job.start);
    const ready = canMarkNoShow(start);
    const at = new Date(start.getTime() + NO_SHOW_AFTER_MIN * 60_000).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    return (
      <div className="phone owner">
        <div className="top dusk"><Back to="/o/today">오늘 근무</Back><h1 style={{ fontSize: 26 }}>{senior?.name} 님이 안 오셨나요?</h1></div>
        <div className="body">
          <p style={{ margin: 0 }}>먼저 전화해 보시고, 연락이 안 되면 아래를 눌러 주세요. 노쇼 기록은 집계로만 남아요.</p>
          {senior?.phone && <a className="ghost" href={`tel:${senior.phone}`}>{senior.name} 님께 전화하기</a>}
          <button className="big dusk" type="button" disabled={!ready} onClick={async () => { await api.markNoShow(a.id); nav('/o/today'); }}>안 오셨어요 (노쇼)</button>
          {!ready && <p className="small muted" style={{ margin: 0 }}>근무 시작 30분 뒤({at})부터 누를 수 있어요. 길이 막히거나 늦을 수 있으니 조금만 기다려 주세요.</p>}
          <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>다른 문제가 있었나요? 신고하기</Link>
        </div>
      </div>
    );
  }

  const minutes = minutesBetween(job.start, job.end);
  const wage = jobPay(job);
  const fee = platformFee(wage);
  const monthly = job.hourlyWage * 4 * 22; // 하루 4시간 × 22일 예시
  const convFee = conversionFee(monthly);
  const finished = a.status === 'completed';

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
        <div className="card kv" style={{ border: 'none', display: 'grid' }}>
          <span className="muted">근무 시간</span><b>{clock(a.checkInAt)} ~ {clock(a.checkOutAt) || '퇴근 전'} ({hoursLabel(minutes)})</b>
          <span className="muted">{payout.copy.ownerWageLine}</span><b style={{ color: 'var(--leaf)' }}>{won(wage)}</b>
          <span className="muted">이용료 (카드 결제)</span><b>{won(fee)}</b>
        </div>
        {a.status === 'checked_in' && (
          <div className="card" role="status" style={{ background: 'var(--sun-tint)', boxShadow: 'none' }}>
            <b>아직 퇴근을 누르지 않으셨어요</b>
            <div className="small">일이 정말 끝났는지 확인한 뒤 마무리해 주세요. 마무리하면 되돌릴 수 없어요.</div>
          </div>
        )}
        {payout.method === 'direct' && !finished && (
          <div className="card" style={{ border: 'none' }}>
            <div className="small muted">급여 보낼 계좌</div>
            <b>일하신 분께 계좌를 물어보고 보내 주세요 {isToss ? '' : '(앱 계좌 등록은 준비 중)'}</b>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700, minHeight: 44, cursor: 'pointer' }}>
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} style={{ width: 26, height: 26, accentColor: 'var(--main)' }} />
              {payout.copy.ownerDoneAction}
            </label>
          </div>
        )}
        <div className="card" style={{ border: 'none' }}>
          <h2 style={{ fontSize: 21 }}>어떠셨어요?</h2>
          <div className="seg" role="group" aria-label="어르신 평가">
            {RATINGS.map((r) => (
              <button key={r.id} type="button" aria-pressed={rating === r.id} onClick={() => setRating(r.id)} style={{ fontSize: 18 }}>{r.label}</button>
            ))}
          </div>
          <div className="small muted">일하신 분은 누가 어떤 평가를 남겼는지 볼 수 없어요.</div>
          <Link to={`/report?t=application&id=${a.id}&r=owner`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>문제가 있었나요? 신고하기</Link>
        </div>
        <div className="card" style={{ border: '2px dashed var(--line)' }}>
          <b>계속 함께하고 싶으세요? 앱에서 정식 채용하면</b>
          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
            <li>근로계약서를 바로 만들어 드려요</li>
            <li>고령자 고용 지원금 받을 수 있는지 확인하고 신청을 도와 드려요</li>
            <li>일하신 분의 출근·평가 기록이 끊기지 않고 이어져요</li>
          </ul>
          <div className="small muted">전환 수수료: {convFee === undefined ? '별도 안내 (받는 혜택보다 작게, 법정 상한 안에서)' : won(convFee)}</div>
          <button className="ghost" type="button" disabled={hireSent} onClick={async () => { await api.proposeHire(session.storeId, a.seniorId, monthly); setHireSent(true); }}>
            {hireSent ? '일하신 분께 제안을 보냈어요' : '정식 채용 제안하기'}
          </button>
        </div>
      </div>
      <div className="foot">
        <button className="big dusk" type="button" disabled={busy || !rating || (!finished && payout.method === 'direct' && !paid)} style={{ minHeight: 60, fontSize: 24 }}
          onClick={() => once(finish)}>
          {busy ? '저장하는 중…' : finished ? '평가 저장' : '확인 완료'}
        </button>
      </div>
    </div>
  );
}
