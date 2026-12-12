import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, needsLogin, session } from '../../data';
import { today } from '../../data/seed';
import { minutesBetween, wageFor, won } from '../../domain/fees';
import { MIN_HOURLY_WAGE } from '../../domain/wage';
import { getPayout } from '../../payment';
import { Icon, TabBar, TaskIcon, hoursLabel, ownerTabs } from '../../components/ui';

const TASKS = ['주방 보조', '설거지', '급식 배식', '홀 서빙', '재료 손질', '매장 보조(진열·포장)', '짐 운반·상하차', '현장 보조(인테리어·시공)', '청소·정리', '기타'];
const DRAFT_KEY = 'gamjailson-post-draft';

type Draft = { task: string; date: string; start: string; end: string; headcount: number; wage: number; note: string };
const initial: Draft = { task: '주방 보조', date: today(), start: '11:00', end: '14:00', headcount: 1, wage: 11000, note: '편한 신발만 신고 오세요.' };

export default function Post() {
  const nav = useNavigate();
  // 로그인하러 갔다 오면 쓰던 내용을 그대로 되살려요
  const [d, setD] = useState<Draft>(() => {
    try {
      return { ...initial, ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') };
    } catch {
      return initial;
    }
  });
  useEffect(() => sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)), [d]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD({ ...d, [k]: v });

  const min = minutesBetween(d.start, d.end);
  const payout = getPayout();
  const q = payout.quote(wageFor(d.wage, Math.max(0, min)));
  const errors = [
    min <= 0 && '끝나는 시간이 시작보다 늦어야 해요.',
    d.wage < MIN_HOURLY_WAGE && `시급은 최저임금(${won(MIN_HOURLY_WAGE)}) 이상이어야 해요.`,
    d.headcount < 1 && '1명 이상이어야 해요.',
  ].filter(Boolean) as string[];

  return (
    <div className="phone owner">
      <div className="top brown">
        <span className="brand" style={{ fontSize: 22 }}><img src="./icon-192.png" alt="" width="28" height="28" style={{ borderRadius: 8 }} />감자일손 사장님</span>
        <h1 style={{ fontSize: 26 }}>오늘 필요한 일손,<br />3분이면 구해요</h1>
        <div className="sub">근로계약서·지급명세 자료는 앱이 알아서 만들어요.</div>
      </div>
      <form
        className="body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (errors.length) return;
          if (needsLogin('/o/post')) {
            nav('/');
            return;
          }
          const j = await api.createJob(session.storeId, { task: d.task, date: d.date, start: d.start, end: d.end, headcount: d.headcount, hourlyWage: d.wage, note: d.note });
          sessionStorage.removeItem(DRAFT_KEY);
          nav(`/o/jobs/${j.id}`);
        }}
      >
        <div className="card" style={{ gap: 12 }}>
          <b>어떤 일인가요?</b>
          <div className="chips">
            {TASKS.map((t) => (
              <button key={t} type="button" aria-pressed={d.task === t} onClick={() => set('task', t)}>
                <TaskIcon task={t} size={26} />{t}
              </button>
            ))}
          </div>
        </div>
        <div className="card" style={{ gap: 12 }}>
          <b>언제, 몇 명?</b>
          <div className="grid2">
            <label className="field">날짜<input type="date" value={d.date} min={today()} onChange={(e) => set('date', e.target.value)} /></label>
            <label className="field">몇 명<input type="number" min={1} max={10} value={d.headcount} onChange={(e) => set('headcount', Number(e.target.value))} /></label>
            <label className="field">시작<input type="time" value={d.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label className="field">끝<input type="time" value={d.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
        </div>
        <div className="card" style={{ gap: 12 }}>
          <b>시급과 안내</b>
          <label className="field">시급 (원)<input type="number" step={100} value={d.wage} onChange={(e) => set('wage', Number(e.target.value))} /></label>
          <label className="field">한 줄 안내 <span className="small muted" style={{ fontWeight: 400 }}>(준비물, 식사 제공 등)</span>
            <input value={d.note} onChange={(e) => set('note', e.target.value)} />
          </label>
        </div>
        <div className="card" style={{ background: 'var(--owner-tint)', borderColor: '#f3d6bd', boxShadow: 'none' }}>
          <div className="row small"><span>{payout.copy.ownerWageLine} {min > 0 ? `(${hoursLabel(min)})` : ''}</span><b>{won(q.wage)}</b></div>
          <div className="row small"><span>감자일손 이용료 (10%, 최대 5,000원)</span><b>{won(q.fee)}</b></div>
          <div className="row" style={{ borderTop: '1px dashed #e6c3a3', paddingTop: 8, marginTop: 4 }}><b>1명 기준 합계</b><b style={{ fontSize: 20, color: 'var(--owner)' }}>{won(q.wage + q.fee)}</b></div>
        </div>
        {errors.map((m) => <p key={m} className="err" style={{ margin: 0 }}>{m}</p>)}
        <button className="big brown" type="submit" disabled={errors.length > 0}>
          {session.guest ? '로그인하고 공고 올리기' : '공고 올리기'}
        </button>
        {session.guest && <p className="small muted center" style={{ margin: 0, display: 'flex', gap: 6, justifyContent: 'center' }}><Icon name="shield" size={16} />쓰신 내용은 로그인 뒤에도 그대로 남아 있어요</p>}
      </form>
      {!session.guest && <TabBar items={ownerTabs} />}
    </div>
  );
}
