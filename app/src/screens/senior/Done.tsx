import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, session } from '../../data';
import { kstMonth } from '../../domain/kst';
import { jobPay, minutesBetween, payBreakdown, won } from '../../domain/fees';
import type { Rating } from '../../domain/types';
import { getPayout } from '../../payment';
import { SHORT_NOTICE_MIN, shortMinutes } from '../../domain/worked';
import { Back, Loading, clock, hoursLabel, useData } from '../../components/ui';

export const RATINGS: { id: Rating; label: string }[] = [
  { id: 'good', label: '좋았어요' },
  { id: 'ok', label: '보통' },
  { id: 'bad', label: '아쉬워요' },
];

export default function Done() {
  const { id = '' } = useParams();
  const s = useData(() => api.getApplication(id), [id]);
  const month = kstMonth();
  const earn = useData(() => api.myEarnings(session.seniorId, month), [month]);
  const [rating, setRating] = useState<Rating>();
  useEffect(() => {
    api.myRating(id, 'senior').then(setRating);
  }, [id]);
  if (!s) return <Loading />;
  const { application: a, view: { job, store } } = s;
  const min = minutesBetween(job.start, job.end);
  const wage = jobPay(job);
  const short = shortMinutes(job, a.checkInAt, a.checkOutAt);
  const pay = payBreakdown(job.hourlyWage, job.start, job.end, job.fivePlus);

  return (
    <div className="phone">
      <div className="top sun" style={{ paddingTop: 14 }}>
        <Back to="/s/shifts">내 일정</Back>
        <h1 style={{ fontSize: 34 }}>오늘도 수고하셨어요</h1>
        <div>{store.name} · {clock(a.checkInAt)} ~ {clock(a.checkOutAt)}</div>
      </div>
      <div className="body">
        <div className="card" style={{ border: 'none' }}>
          <b className="muted">받으실 돈</b>
          <div className="num" style={{ fontSize: 38, color: 'var(--leaf)' }}>{won(wage)}</div>
          <div className="small muted">
            {hoursLabel(min)} × 시급 {won(job.hourlyWage)}{pay.night + pay.overtime > 0 ? ` + 밤·연장 가산 ${won(pay.night + pay.overtime)}` : ''}
            <br />
            {getPayout().copy.seniorPayLine}
          </div>
          {short > SHORT_NOTICE_MIN && <div className="small" style={{ background: 'var(--sun-tint)', borderRadius: 14, padding: '10px 14px' }}>공고 시간보다 {hoursLabel(short)} 짧게 일한 것으로 기록됐어요. 위 금액은 공고 시간대로 계산한 것이라, 실제 받을 돈은 사장님과 확인해 주세요.</div>}
          <Link to={`/report?t=application&id=${a.id}&r=senior&why=${encodeURIComponent('임금을 안 줘요')}`} className="small tap" style={{ color: 'var(--soft)', fontWeight: 700 }}>돈을 아직 못 받으셨나요? 알려 주세요</Link>
        </div>
        <div className="card" style={{ border: 'none' }}>
          <h2 style={{ fontSize: 24 }}>가게는 어떠셨어요?</h2>
          <div className="seg" role="group" aria-label="가게 평가">
            {RATINGS.map((r) => (
              <button key={r.id} type="button" aria-pressed={rating === r.id} onClick={async () => { await api.rate(a.id, 'senior', r.id); setRating(r.id); }} style={{ minHeight: 72 }}>
                {r.label}
              </button>
            ))}
          </div>
          {rating && <div className="small" style={{ color: 'var(--leaf)', fontWeight: 700 }}>고맙습니다! 사장님은 누가 남긴 평가인지 알 수 없어요.</div>}
        </div>
        {earn && (
          <div className="card row fold" style={{ border: 'none', flexDirection: 'row' }}>
            <div><b className="muted small">이번 달 번 돈</b><div className="small">{earn.count}번 일했어요</div>
              {a.status === 'checked_out' && <div className="small muted">이번 일은 사장님이 확인하면 더해져요</div>}</div>
            <div className="num" style={{ fontSize: 28, whiteSpace: 'nowrap' }}>{won(earn.total)}</div>
          </div>
        )}
      </div>
      <div style={{ padding: '0 16px 28px' }}>
        <Link className="big" to="/s/jobs">다른 일 찾아보기</Link>
      </div>
    </div>
  );
}
