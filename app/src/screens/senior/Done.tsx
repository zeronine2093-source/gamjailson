import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, session } from '../../data';
import { kstMonth } from '../../domain/kst';
import { jobPay, minutesBetween, won } from '../../domain/fees';
import type { Rating } from '../../domain/types';
import { getPayout } from '../../payment';
import { clock, useData } from '../../components/ui';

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
  if (!s) return <div className="phone"><div className="body">불러오는 중…</div></div>;
  const { application: a, view: { job, store } } = s;
  const min = minutesBetween(job.start, job.end);
  const wage = jobPay(job);

  return (
    <div className="phone">
      <div className="top yolk" style={{ paddingTop: 44 }}>
        <h1 style={{ fontSize: 34 }}>오늘도 수고하셨어요</h1>
        <div>{store.name} · {clock(a.checkInAt)} ~ {clock(a.checkOutAt)}</div>
      </div>
      <div className="body">
        <div className="card" style={{ border: 'none' }}>
          <b className="muted">받으실 돈</b>
          <div className="num" style={{ fontSize: 44, color: 'var(--leaf)' }}>{won(wage)}</div>
          <div className="small muted">
            {Math.round(min / 6) / 10}시간 × 시급 {won(job.hourlyWage)}
            <br />
            {getPayout().copy.seniorPayLine}
          </div>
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
          <div className="card row" style={{ border: 'none', flexDirection: 'row' }}>
            <div><b className="muted small">이번 달 번 돈</b><div className="small">{earn.count}번 일했어요</div></div>
            <div className="num" style={{ fontSize: 28 }}>{won(earn.total)}</div>
          </div>
        )}
      </div>
      <div style={{ padding: '0 16px 28px' }}>
        <Link className="big" to="/s/jobs">다른 일 찾아보기</Link>
      </div>
    </div>
  );
}
