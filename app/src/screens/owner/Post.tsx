import { Brand } from '../../components/Brand';
import LocateButton from '../../components/LocateButton';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { siteFirstCategory } from '../../domain/place';
import { WEEKDAY_LABEL, addDays, seriesDates, weekdaysLabel } from '../../domain/series';
import { startOf } from '../../domain/cancel';
import { editBlockReason, isCoreChange } from '../../domain/jobEdit';
import { toKorean } from '../../data/errors';
import { api, needsLogin, session } from '../../data';
import { today } from '../../data/seed';
import { FEE_FREE, minutesBetween, payBreakdown, won } from '../../domain/fees';
import { ieyo } from '../../domain/josa';
import { MAX_TODOS, todoOptions } from '../../domain/todos';
import { MAX_HEADCOUNT, postErrors } from '../../domain/postRules';
import { getPayout } from '../../payment';
import { Icon, Skeleton, TabBar, TaskIcon, dayLabel, hoursLabel, ownerTabs, timeRange, useData, useOnce } from '../../components/ui';

const TASKS = ['주방 보조', '설거지', '급식 배식', '홀 서빙', '재료 손질', '매장 보조(진열·포장)', '짐 운반·상하차', '현장 보조(인테리어·시공)', '청소·정리', '기타'];
const DRAFT_KEY = 'gamjailson-post-draft';

type Draft = { task: string; date: string; start: string; end: string; headcount: number; wage: number; note: string; todos: string[]; site?: boolean; workAddress?: string; workLat?: number; workLng?: number };
/** 시작 시간이 이미 지났으면 내일부터 */
const firstDate = (start: string) => (startOf(today(), start) > new Date() ? today() : addDays(today(), 1));
const initial = (): Draft => ({ task: '주방 보조', date: firstDate('11:00'), start: '11:00', end: '14:00', headcount: 1, wage: 11000, note: '편한 신발만 신고 오세요.', todos: ['채소·재료 손질', '주방 정리'] });

async function findJob(id: string) {
  const j = (await api.ownerJobs(session.storeId)).find((x) => x.id === id);
  if (!j) throw new Error('공고를 찾을 수 없어요');
  return j;
}

export default function Post() {
  const nav = useNavigate();
  const { id: editId } = useParams();
  const editing = useData(() => (editId ? findJob(editId) : Promise.resolve(undefined)), [editId]);
  const apps = useData(() => (editId ? api.applicants(editId) : Promise.resolve([])), [editId]);
  const [loadedEdit, setLoadedEdit] = useState(false);
  const [loadedCopy, setLoadedCopy] = useState('');
  const [params] = useSearchParams();
  const copyId = params.get('copy');
  const copying = useData(() => (copyId ? findJob(copyId) : Promise.resolve(undefined)), [copyId]);
  type Mode = 'once' | 'multi' | 'weekly';
  const [mode, setMode] = useState<Mode>('once');
  const [dates, setDates] = useState<string[]>([]);
  const [pickDate, setPickDate] = useState(today());
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [until, setUntil] = useState(addDays(today(), 56));
  const [priority, setPriority] = useState(false);
  // 일해 본 분이 없는 가게가 켜면 아무도 공고를 못 봐요. 확정해 본 적이 있을 때만 보여 줘요
  const prog = useData(() => (session.storeId && !session.guest ? api.ownerProgress(session.storeId) : Promise.resolve(undefined)), []);
  const canPriority = (prog?.confirmed ?? 0) > 0;
  const [saveErr, setSaveErr] = useState('');
  const [busy, once] = useOnce();
  // 로그인하러 갔다 오면 쓰던 내용을 그대로 되살려요
  const [d, setD] = useState<Draft>(() => {
    try {
      const d: Draft = { ...initial(), ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') };
      return startOf(d.date, d.start || '00:00') <= new Date() ? { ...d, date: firstDate(d.start || '00:00') } : d;
    } catch {
      return initial();
    }
  });
  useEffect(() => {
    if (editing && !loadedEdit) {
      setD({ task: editing.task, date: editing.date, start: editing.start, end: editing.end, headcount: editing.headcount, wage: editing.hourlyWage, note: editing.note, todos: editing.todos ?? [], site: !!editing.workAddress, workAddress: editing.workAddress, workLat: editing.workLat, workLng: editing.workLng });
      setLoadedEdit(true);
    }
  }, [editing, loadedEdit]);
  useEffect(() => {
    if (!copying || loadedCopy === copying.id) return;
    setLoadedCopy(copying.id); // 다시 불러와도 고치던 내용은 그대로 둬요
    setD({ task: copying.task, date: firstDate(copying.start), start: copying.start, end: copying.end, headcount: copying.headcount, wage: copying.hourlyWage, note: copying.note, todos: copying.todos ?? [], site: !!copying.workAddress, workAddress: copying.workAddress, workLat: copying.workLat, workLng: copying.workLng });
  }, [copying, loadedCopy]);
  useEffect(() => { if (!editId) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); }, [d, editId]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD({ ...d, [k]: v });

  const st = useData(() => (session.storeId && !session.guest ? api.storeInfo(session.storeId) : Promise.resolve(undefined)), []);
  useEffect(() => {
    if (st && d.site === undefined && !editId && !copyId) setD((x) => ({ ...x, site: siteFirstCategory(st.category) }));
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const min = d.start && d.end ? minutesBetween(d.start, d.end) : 0;
  const payout = getPayout();
  const timed = !!d.start && !!d.end; // 시간을 지운 동안 금액이 깨져 보이지 않게
  const pay = payBreakdown(d.wage, timed ? d.start : '00:00', timed ? d.end : '00:00', !!st?.fivePlus);
  const q = payout.quote(pay.total);
  const options = todoOptions(d.task);
  const toggleTodo = (t: string) => set('todos', d.todos.includes(t) ? d.todos.filter((x) => x !== t) : d.todos.length < MAX_TODOS ? [...d.todos, t] : d.todos);
  /** 오늘 이미 지난 시간대를 고르면 내일로 옮겨요 */
  const pickTime = (start: string, end: string) => setD({ ...d, start, end, date: !editId && startOf(d.date, start) <= new Date() ? firstDate(start) : d.date });
  const pickTask = (t: string) => setD({ ...d, task: t, todos: todoOptions(t).slice(0, 2) });
  // 템플릿으로 만든 공고 문장 (AI 아님)
  const whenLabel = mode === 'weekly' ? (weekdays.length ? `매주 ${weekdaysLabel(weekdays)}` : '매주 (요일을 골라 주세요)') : mode === 'multi' ? (dates.length ? `${dates.map((x) => dayLabel(x)).join(', ')}` : '(날짜를 골라 주세요)') : d.date ? dayLabel(d.date) : '(날짜를 골라 주세요)';
  const weeklyPreview = mode === 'weekly' ? seriesDates(weekdays, today(), until) : [];
  const sentence = `${whenLabel} ${timeRange(d.start, d.end)}, ${st?.name ?? '우리 가게'}에서 ${d.task} ${d.headcount}명 구해요. 시급 ${won(d.wage)}, 이날 ${won(pay.total)} 받아요.${d.todos.length ? ` 할 일은 ${ieyo(d.todos.join(', '))}.` : ''}${d.note ? ` ${d.note}` : ''}`;
  const counts = {
    active: apps?.filter((x) => x.application.status === 'applied' || x.application.status === 'confirmed').length ?? 0,
    confirmed: apps?.filter((x) => ['confirmed', 'checked_in', 'checked_out', 'completed'].includes(x.application.status)).length ?? 0,
    started: apps?.filter((x) => ['checked_in', 'checked_out', 'completed', 'no_show'].includes(x.application.status)).length ?? 0,
  };
  const place = d.site ? { workAddress: d.workAddress?.trim() || undefined, workLat: d.workLat, workLng: d.workLng } : { workAddress: undefined, workLat: undefined, workLng: undefined };
  const after = { task: d.task, date: d.date, start: d.start, end: d.end, headcount: d.headcount, hourlyWage: d.wage, note: d.note, ...place };
  const core = !!editing && isCoreChange(editing, after);
  const errors = [
    editing && editBlockReason(editing, after, counts),
    d.site && !d.workAddress?.trim() && '일하는 곳 주소를 적어 주세요.',
    mode === 'multi' && dates.length === 0 && "날짜를 고르고 '날짜 추가'를 눌러 주세요.",
    mode === 'weekly' && !until && '언제까지 반복할지 골라 주세요.',
    mode === 'weekly' && weekdays.length === 0 && '반복할 요일을 골라 주세요.',
    ...postErrors({ dates: mode === 'multi' ? dates : mode === 'weekly' ? [] : [d.date], start: d.start, end: d.end, headcount: d.headcount, wage: d.wage }),
  ].filter(Boolean) as string[];

  async function submit() {
    if (editId) {
      await api.updateJob(editId, { task: d.task, date: d.date, start: d.start, end: d.end, headcount: d.headcount, hourlyWage: d.wage, note: d.note, todos: d.todos, ...place });
      nav(`/o/jobs/${editId}`);
      return;
    }
    const base = { task: d.task, date: d.date, start: d.start, end: d.end, headcount: d.headcount, hourlyWage: d.wage, note: d.note, todos: d.todos, priorityHours: priority && canPriority ? 2 : 0, ...place };
    if (mode === 'weekly') {
      await api.createSeries(session.storeId, { ...base, weekdays, until });
      sessionStorage.removeItem(DRAFT_KEY);
      nav('/o/jobs');
    } else if (mode === 'multi') {
      for (const dt of [...dates].sort()) {
        await api.createJob(session.storeId, { ...base, date: dt });
        // 올린 날짜는 바로 빼요: 중간에 끊겨도 다시 누르면 남은 날짜만 올라가요
        setDates((xs) => xs.filter((x) => x !== dt));
      }
      sessionStorage.removeItem(DRAFT_KEY);
      nav('/o/jobs');
    } else {
      const j = await api.createJob(session.storeId, base);
      sessionStorage.removeItem(DRAFT_KEY);
      nav(`/o/jobs/${j.id}`, { state: { posted: true } });
    }
  }

  // 원래 공고를 다 불러오기 전에는 폼을 열지 않아요 (기본값으로 덮어쓰는 것 방지)
  if (editId && (!loadedEdit || !apps)) return <div className="phone owner"><div className="body"><Skeleton /></div></div>;

  return (
    <div className="phone owner">
      {editId ? (
        <div className="top dusk">
          <button className="link" type="button" onClick={() => nav(`/o/jobs/${editId}`)} style={{ alignSelf: 'flex-start', color: '#fff' }}>‹ 지원자 보기</button>
          <h1 style={{ fontSize: 26 }}>공고 고치기</h1>
          <div className="sub">{counts.active > 0 ? `지원자 ${counts.active}명이 있어요` : '아직 지원자가 없어서 마음껏 고칠 수 있어요'}</div>
        </div>
      ) : (
      <div className="top dusk">
        <Brand size={21} light after="사장님" />
        <h1 style={{ fontSize: 26 }}>오늘 필요한 일손,<br />3분이면 구해요</h1>
        <div className="sub">근로계약서·지급명세 자료는 앱이 알아서 만들어요.</div>
      </div>
      )}
      <form
        className="body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (errors.length) return;
          if (needsLogin('/o/post')) {
            nav('/');
            return;
          }
          await once(async () => {
            setSaveErr('');
            try {
              await submit();
            } catch (er) {
              setSaveErr(toKorean(er as Error));
            }
          });
        }}
      >
        <div className="card" style={{ gap: 12 }}>
          <b>어떤 일인가요?</b>
          <div className="chips">
            {TASKS.map((t) => (
              <button key={t} type="button" aria-pressed={d.task === t} onClick={() => pickTask(t)}>
                <TaskIcon task={t} size={26} />{t}
              </button>
            ))}
          </div>
        </div>
        <div className="card" style={{ gap: 10 }}>
          <b>할 일을 골라 주세요 <span className="small muted" style={{ fontWeight: 400 }}>(최대 {MAX_TODOS}개)</span></b>
          {options.map((t) => (
            <label key={t} className={`check-row${d.todos.includes(t) ? ' on owner-on' : ''}`} style={{ padding: 10, fontSize: 16 }}>
              <input type="checkbox" checked={d.todos.includes(t)} onChange={() => toggleTodo(t)} />
              <span>{t}</span>
            </label>
          ))}
        </div>
        <div className="card" style={{ gap: 12 }}>
          <b>언제, 몇 명?</b>
          {!editId && (
            <div className="seg3">
              {([['once', '하루'], ['multi', '여러 날 (대목)'], ['weekly', '매주 반복']] as const).map(([m, t]) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{t}</button>
              ))}
            </div>
          )}
          {mode === 'multi' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="small muted">명절·김장·이사철처럼 바쁜 날을 미리 한 번에 올려요.</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <span className="field" style={{ flex: 1, minWidth: 0 }}><input type="date" aria-label="추가할 날짜" value={pickDate} min={today()} onChange={(e) => setPickDate(e.target.value)} /></span>
                <button type="button" className="ghost" style={{ width: 'auto', padding: '0 16px', borderColor: 'var(--owner)', color: 'var(--owner)' }} onClick={() => pickDate && !dates.includes(pickDate) && setDates([...dates, pickDate].sort())}>날짜 추가</button>
              </div>
              <div className="pills">{dates.map((x) => <button key={x} type="button" className="pill orange tap" aria-label={`${dayLabel(x)} 빼기`} style={{ border: 'none', cursor: 'pointer' }} onClick={() => setDates(dates.filter((y) => y !== x))}>{dayLabel(x)} ✕</button>)}</div>
            </div>
          )}
          {mode === 'weekly' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="weekdays">
                {WEEKDAY_LABEL.map((w, i) => (
                  <button key={w} type="button" aria-pressed={weekdays.includes(i + 1)} onClick={() => setWeekdays(weekdays.includes(i + 1) ? weekdays.filter((x) => x !== i + 1) : [...weekdays, i + 1])}>{w}</button>
                ))}
              </div>
              <label className="field">언제까지<input type="date" value={until} min={today()} onChange={(e) => setUntil(e.target.value)} /></label>
              <div className="small muted">앞으로 4주치 공고를 미리 올려 두고, 날이 지나면 앱이 계속 채워요.{weeklyPreview.length ? ` 지금 ${weeklyPreview.length}건이 올라가요.` : ''} 언제든 '내 공고'에서 멈출 수 있어요.</div>
            </div>
          )}
          {mode === 'once' && !editId && (
            <div className="seg3" role="group" aria-label="날짜 빨리 고르기" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              {([[0, '오늘'], [1, '내일'], [2, '모레']] as const).map(([n, t]) => (
                <button key={n} type="button" aria-pressed={d.date === addDays(today(), n)} onClick={() => set('date', addDays(today(), n))}>{t}</button>
              ))}
            </div>
          )}
          <div className="seg3" role="group" aria-label="시간 빨리 고르기">
            {([['아침', '07:00', '10:00'], ['점심', '11:00', '14:00'], ['저녁', '17:00', '21:00']] as const).map(([t, start, end]) => (
              <button key={t} type="button" aria-pressed={d.start === start && d.end === end} onClick={() => pickTime(start, end)}>{t}<span style={{ display: 'block', fontWeight: 500, fontSize: 14 }}>{Number(start.slice(0, 2))}~{Number(end.slice(0, 2))}시</span></button>
            ))}
          </div>
          <div className="grid2">
            {mode === 'once' && <label className="field">날짜<input type="date" value={d.date} min={today()} onChange={(e) => set('date', e.target.value)} /></label>}
            <label className="field" style={mode === 'once' ? undefined : { gridColumn: '1 / -1' }}>몇 명<input type="number" min={1} max={MAX_HEADCOUNT} inputMode="numeric" value={d.headcount || ''} onChange={(e) => set('headcount', Number(e.target.value))} /></label>
            <label className="field">시작<input type="time" value={d.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label className="field">끝<input type="time" value={d.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
        </div>
        <div className="card" style={{ gap: 10 }}>
          <b>어디서 일하나요?</b>
          <div className="seg3" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button type="button" aria-pressed={!d.site} onClick={() => set('site', false)}>우리 가게</button>
            <button type="button" aria-pressed={!!d.site} onClick={() => set('site', true)}>다른 곳 (현장)</button>
          </div>
          {!d.site ? (
            <div className="small muted">{st?.address ?? '가입할 때 적은 가게 주소'}에서 일해요.</div>
          ) : (
            <>
              <label className="field">일하는 곳 주소<input value={d.workAddress ?? ''} maxLength={120} onChange={(e) => setD({ ...d, workAddress: e.target.value, workLat: undefined, workLng: undefined })} placeholder="예: 대구 수성구 범어동 ○○아파트" /></label>
              <LocateButton saved={!!d.workLat} label={d.workLat ? '현장 위치 저장됨' : '지금 현장에 있어요, 위치 저장'} onFound={(p) => setD((x) => ({ ...x, workLat: p.lat, workLng: p.lng }))} />
              <div className="small muted">{d.workLat ? '일하시는 분이 현장 200m 안에서 버튼만 누르면 출근돼요.' : '위치를 저장하지 않으면, 일하시는 분이 사장님 휴대폰에 띄운 출근 QR을 찍어서 출근해요.'} 이 주소는 공고에 보여요. 집 호수 같은 자세한 주소는 확정 뒤에 알려 주세요.</div>
            </>
          )}
        </div>
        <div className="card" style={{ gap: 12 }}>
          <b>시급과 안내</b>
          <label className="field">시급 (원)<input type="number" step={100} inputMode="numeric" value={d.wage || ''} onChange={(e) => set('wage', Number(e.target.value))} /></label>
          <label className="field">한 줄 안내 <span className="small muted" style={{ fontWeight: 400 }}>(준비물, 식사 제공 등)</span>
            <input value={d.note} maxLength={200} onChange={(e) => set('note', e.target.value)} />
          </label>
        </div>
        <div className="card" style={{ background: 'var(--owner-tint)', borderColor: '#d9d8f0', boxShadow: 'none' }}>
          <div className="row small"><span>{payout.copy.ownerWageLine} {min > 0 ? `(${hoursLabel(min)})` : ''}</span><b>{won(pay.base)}</b></div>
          {pay.night > 0 && <div className="row small"><span>야간 가산 (22시~6시, 50%)</span><b>{won(pay.night)}</b></div>}
          {pay.overtime > 0 && <div className="row small"><span>연장 가산 (8시간 넘는 부분, 50%)</span><b>{won(pay.overtime)}</b></div>}
          {st?.fivePlus && pay.night + pay.overtime === 0 && <div className="small muted">5인 이상 가게예요. 밤이나 8시간 넘게 일하면 가산수당이 자동으로 붙어요.</div>}
          <div className="row small"><span>하루일손 이용료</span><b>{FEE_FREE ? '지금은 무료' : won(q.fee)}</b></div>
          <div className="row" style={{ borderTop: '1px dashed #c3c2e4', paddingTop: 8, marginTop: 4 }}><b>1명{mode !== 'once' && !editId ? '·1회' : ''} 기준 합계</b><b style={{ fontSize: 20, color: 'var(--owner)' }}>{won(q.wage + (FEE_FREE ? 0 : q.fee))}</b></div>
        </div>
        <div className="card" style={{ gap: 10 }}>
          <div className="row"><b>이렇게 보여요</b><span className="small muted">올리기 전에 확인해 보세요</span></div>
          <div className="card job" style={{ pointerEvents: 'none', boxShadow: 'none', border: '1.5px solid var(--line)' }}>
            <TaskIcon task={d.task} />
            <div className="meta">
              <div className="title">{d.task}</div>
              <div className="store">{st?.name ?? '우리 가게'}{st?.category ? ` · ${st.category}` : ''}{d.site && d.workAddress ? ` · 현장: ${d.workAddress}` : ''}</div>
              <div className="when">{whenLabel} {timeRange(d.start, d.end)}{min > 0 ? ` · ${hoursLabel(min)}` : ''}</div>
              <div className="bottom"><div><div className="small muted">시급 {won(d.wage)}</div><div className="money">{won(pay.total)}</div></div></div>
            </div>
          </div>
          <div className="small" style={{ background: 'var(--owner-tint)', borderRadius: 18, padding: '12px 14px', lineHeight: 1.6 }}>{sentence}</div>
        </div>
        {!editId && canPriority && (
          <label className={`check-row${priority ? ' on owner-on' : ''}`} style={{ padding: 12, fontSize: 16 }}>
            <input type="checkbox" checked={priority} onChange={() => setPriority(!priority)} />
            <span><b>전에 일한 분께 먼저 보여 주기</b><span className="small muted" style={{ display: 'block', fontWeight: 400 }}>2시간 동안은 우리 가게에서 일해 본 분만 볼 수 있어요. 단골 바로 확정을 켜 두면 바로 확정돼요.</span></span>
          </label>
        )}
        {editId && counts.active > 0 && (
          <div className="card" style={{ gap: 6, background: core ? 'var(--sun-tint)' : undefined, boxShadow: 'none' }}>
            <b>{core ? '지원자에게 다시 확인을 받아요' : '고칠 때 알아 두세요'}</b>
            <div className="small">날짜·시간·시급·업무를 바꾸면 지원자 {counts.active}명에게 바뀐 내용을 알리고 다시 확인을 받아요. 확정된 분은 바뀐 계약서에 다시 동의해야 출근할 수 있고, 원하면 불이익 없이 취소할 수 있어요.</div>
            <div className="small muted">지원자가 있으면 시급은 올리기만 할 수 있어요. 안내 문구·할 일·모집 인원 늘리기는 바로 바뀌어요.</div>
          </div>
        )}
        {errors.map((m) => <p key={m} className="err" style={{ margin: 0 }}>{m}</p>)}
        {saveErr && <p role="alert" className="err" style={{ margin: 0 }}>{saveErr}</p>}
        <button className="big dusk" type="submit" disabled={busy || errors.length > 0}>
          {busy ? '올리는 중…' : editId ? (core && counts.active > 0 ? '고치고 지원자에게 알리기' : '고친 내용 저장') : session.guest ? '로그인하고 공고 올리기' : mode === 'weekly' ? '매주 반복 공고 올리기' : mode === 'multi' && dates.length > 1 ? `${dates.length}일 한 번에 올리기` : '공고 올리기'}
        </button>
        {session.guest && <p className="small muted center" style={{ margin: 0, display: 'flex', gap: 6, justifyContent: 'center' }}><Icon name="shield" size={16} />쓰신 내용은 로그인 뒤에도 그대로 남아 있어요</p>}
      </form>
      {!session.guest && !editId && <TabBar items={ownerTabs} />}
    </div>
  );
}
