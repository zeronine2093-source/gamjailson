import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, session } from '../../data';
import { today } from '../../data/seed';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { MIN_HOURLY_WAGE } from '../../domain/wage';
import { getPayout } from '../../payment';
import { TabBar, ownerTabs } from '../../components/ui';

const TASKS = ['주방 보조', '설거지', '급식 배식', '홀 서빙', '재료 손질', '매장 보조(진열·포장)', '짐 운반·상하차', '현장 보조(인테리어·시공)', '청소·정리', '기타'];

export default function Post() {
  const nav = useNavigate();
  const [task, setTask] = useState('주방 보조');
  const [date, setDate] = useState(today());
  const [start, setStart] = useState('11:00');
  const [end, setEnd] = useState('14:00');
  const [headcount, setHeadcount] = useState(1);
  const [wage, setWage] = useState(11000);
  const [note, setNote] = useState('편한 신발만 신고 오세요.');
  const min = minutesBetween(start, end);
  const payout = getPayout();
  const q = payout.quote(wageFor(wage, Math.max(0, min)));
  const errors = [
    min <= 0 && '끝나는 시간이 시작보다 늦어야 해요.',
    wage < MIN_HOURLY_WAGE && `시급은 최저임금(${won(MIN_HOURLY_WAGE)}) 이상이어야 해요.`,
    headcount < 1 && '1명 이상이어야 해요.',
  ].filter(Boolean) as string[];

  return (
    <div className="phone owner">
      <div className="top brown">
        <div style={{ fontWeight: 700, opacity: 0.9 }}>망원 국수집</div>
        <h1 style={{ fontSize: 30 }}>일손 구하기</h1>
      </div>
      <form
        className="body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (errors.length) return;
          const j = await api.createJob(session.storeId, { task, date, start, end, headcount, hourlyWage: wage, note });
          nav(`/o/jobs/${j.id}`);
        }}
      >
        <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
          <legend style={{ fontWeight: 700, marginBottom: 8, padding: 0 }}>어떤 일인가요?</legend>
          <div className="chips">
            {TASKS.map((t) => (
              <button key={t} type="button" aria-pressed={task === t} onClick={() => setTask(t)}>{t}</button>
            ))}
          </div>
        </fieldset>
        <div className="grid2">
          <label className="field">날짜<input type="date" value={date} min={today()} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="field">몇 명<input type="number" min={1} max={10} value={headcount} onChange={(e) => setHeadcount(Number(e.target.value))} /></label>
          <label className="field">시작<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field">끝<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <label className="field">시급 (원)<input type="number" step={100} value={wage} onChange={(e) => setWage(Number(e.target.value))} /></label>
        <label className="field">한 줄 안내 <span className="small muted" style={{ fontWeight: 400 }}>(준비물, 식사 제공 등)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="card kv small" style={{ border: 'none', display: 'grid' }}>
          <span>{payout.copy.ownerWageLine}</span><b>{won(q.wage)}</b>
          <span>감자일손 이용료 (10%, 최대 5,000원)</span><b>{won(q.fee)}</b>
        </div>
        {errors.map((m) => <p key={m} className="err" style={{ margin: 0 }}>{m}</p>)}
        <button className="big brown" type="submit" disabled={errors.length > 0} style={{ minHeight: 60, fontSize: 24 }}>공고 올리기</button>
      </form>
      <TabBar items={ownerTabs} />
    </div>
  );
}
