import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { api } from '../data';
import { cameFrom } from './ScrollManager';
import { clearLoadFailure, reportLoadFailure } from '../data/loadFailures';
import { kstClock, kstDate } from '../domain/kst';
import { addDays } from '../domain/series';

// 앱을 잠깐 내렸다가 돌아오면 새로 불러와요 (확정·지원 소식이 늦게 보이지 않게)
const STALE_MS = 20_000;
const reloads = new Set<() => void>();
let hiddenAt = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > STALE_MS) [...reloads].forEach((run) => run());
  });
}

/** api 를 부르고, 데이터가 바뀌면 다시 불러오는 훅 */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [data, setData] = useState<T>();
  useEffect(() => {
    let alive = true;
    const run = () => {
      load().then(
        (d) => {
          clearLoadFailure(run);
          if (alive) setData(d);
        },
        (e) => alive && reportLoadFailure(run, e),
      );
    };
    run();
    const off = api.subscribe(run);
    reloads.add(run);
    return () => {
      alive = false;
      reloads.delete(run);
      clearLoadFailure(run);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return data;
}

/** 저장 버튼용: 일이 끝날 때까지 다시 눌러도 한 번만 실행돼요 (화면이 바뀌기 전에 빠르게 두 번 눌러도) */
export function useOnce(): [boolean, (work: () => Promise<void>) => Promise<void>] {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return [busy, run];
}

/** 불러오는 동안: 회색 칸 (글자가 갑자기 튀어나오지 않게) */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <span className="sr-only">불러오는 중</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}
    </div>
  );
}

export function Loading({ owner, back }: { owner?: boolean; back?: [string, string] }) {
  return <div className={`phone${owner ? ' owner' : ''}`}><div className="body" style={{ paddingTop: back ? 84 : 28 }}>{back && <Back to={back[0]}>{back[1]}</Back>}<Skeleton /></div></div>;
}

const Chevron = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export function Back({ to, anywhere, children }: { to: string; /** 어디서 왔든 바로 앞 화면으로 돌아가요 */ anywhere?: boolean; children: ReactNode }) {
  const nav = useNavigate();
  return (
    // 바로 앞 화면이 그 화면이면 진짜 뒤로 가요: 보던 자리로 돌아가고 기록도 쌓이지 않아요
    <Link className="back" to={to} onClick={(e) => { if (cameFrom(to) || (anywhere && (window.history.state?.idx ?? 0) > 0)) { e.preventDefault(); nav(-1); } }}>
      <Chevron />
      {children}
    </Link>
  );
}

const icons = {
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  home: <path d="M4 11l8-7 8 7v9H4z" />,
  chart: <path d="M4 19h16M7 16V9M12 16V5M17 16v-4" />,
  doc: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h7" /></>,
};

export function TabBar({ items }: { items: { to: string; label: string; icon: keyof typeof icons }[] }) {
  return (
    <nav className="tabbar" aria-label="메뉴" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end className={({ isActive }) => (isActive ? 'active' : '')}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[it.icon]}
          </svg>
          {it.label}
        </NavLink>
      ))}
    </nav>
  );
}

export const seniorTabs = [
  { to: '/s/jobs', label: '일 찾기', icon: 'search' as const },
  { to: '/s/shifts', label: '내 일정', icon: 'calendar' as const },
  { to: '/s/me', label: '내 정보', icon: 'person' as const },
];

export const ownerTabs = [
  { to: '/o/today', label: '오늘', icon: 'home' as const },
  { to: '/o/post', label: '일손 구하기', icon: 'plus' as const },
  { to: '/o/jobs', label: '내 공고', icon: 'chart' as const },
  { to: '/o/docs', label: '서류함', icon: 'doc' as const },
];

export function timeRange(start: string, end: string) {
  return `${start} ~ ${end}`;
}

export function hoursLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

export function dayLabel(date: string) {
  const today = kstDate();
  const d = new Date(date + 'T00:00:00');
  const w = '일월화수목금토'[d.getDay()];
  if (date === today) return `오늘 (${w})`;
  if (date === addDays(today, 1)) return `내일 (${w})`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w})`;
}

export function clock(iso?: string) {
  if (!iso) return '';
  return kstClock(iso);
}

/* ---------- 업무별 아이콘·색 ---------- */
type TaskKind = 'kitchen' | 'dish' | 'serve' | 'shop' | 'carry' | 'build' | 'clean' | 'other';
const TASK_STYLE: Record<TaskKind, { bg: string; fg: string; path: ReactNode; label: string }> = {
  kitchen: { bg: '#fff1d6', fg: '#c26a00', label: '주방', path: <><path d="M6 13h12v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" /><path d="M5 13h14" /><path d="M8 13a4 4 0 1 1 8 0" /><path d="M12 5V3" /></> },
  dish: { bg: '#e3f1fb', fg: '#1d6fa8', label: '설거지', path: <><circle cx="12" cy="13" r="7" /><circle cx="12" cy="13" r="3" /><path d="M7 3c1 1.5 1 2.5 0 4M12 2c1 1.5 1 2.5 0 4" /></> },
  serve: { bg: '#fde9e7', fg: '#c0392b', label: '서빙', path: <><path d="M4 17h16" /><path d="M6 17a6 6 0 0 1 12 0" /><path d="M12 9V7" /><path d="M3 20h18" /></> },
  shop: { bg: '#ecebfd', fg: '#5b3cc4', label: '매장', path: <><path d="M4 9l1.5-5h13L20 9" /><path d="M4 9h16v2a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z" /><path d="M5 13v7h14v-7" /></> },
  carry: { bg: '#efe6dc', fg: '#7a4a1e', label: '운반', path: <><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></> },
  build: { bg: '#fff4cc', fg: '#9a6b00', label: '현장', path: <><path d="M14 4l6 6-3 3-6-6z" /><path d="M11 7l-7 7 3 3 7-7" /><path d="M3 21h8" /></> },
  clean: { bg: '#e2f5ea', fg: '#15803d', label: '청소', path: <><path d="M14 3l-3 9" /><path d="M7 12h8l2 9H5z" /><path d="M9 16v5M13 16v5" /></> },
  other: { bg: '#f0ece4', fg: '#6b5e50', label: '기타', path: <><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></> },
};

export function taskKind(task: string): TaskKind {
  if (/설거지/.test(task)) return 'dish';
  if (/주방|재료|급식/.test(task)) return 'kitchen';
  if (/서빙|홀/.test(task)) return 'serve';
  if (/매장|진열|포장|판매/.test(task)) return 'shop';
  if (/운반|상하차|물류|배달/.test(task)) return 'carry';
  if (/현장|인테리어|시공|공사/.test(task)) return 'build';
  if (/청소|정리/.test(task)) return 'clean';
  return 'other';
}

export const TASK_FILTERS: { kind: TaskKind | 'all'; label: string }[] = [
  { kind: 'all', label: '전체' },
  { kind: 'kitchen', label: '주방' },
  { kind: 'serve', label: '서빙' },
  { kind: 'dish', label: '설거지' },
  { kind: 'shop', label: '매장' },
  { kind: 'build', label: '현장' },
  { kind: 'carry', label: '운반' },
  { kind: 'clean', label: '청소' },
];

export function TaskIcon({ task, kind, size = 56 }: { task?: string; kind?: TaskKind; size?: number }) {
  const st = TASK_STYLE[kind ?? taskKind(task ?? '')];
  return (
    <span className="icon-tile" style={{ background: st.bg, color: st.fg, width: size, height: size, borderRadius: Math.round(size * 0.3) }} aria-hidden="true">
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{st.path}</svg>
    </span>
  );
}

export function Icon({ name, size = 18 }: { name: 'pin' | 'clock' | 'won' | 'people' | 'bolt' | 'shield' | 'star' | 'chev'; size?: number }) {
  const p: Record<string, ReactNode> = {
    pin: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    won: <><path d="M4 7l3 10 3-8 2 0 3 8 3-10" /><path d="M3 11h18M3 14h18" /></>,
    people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2" /></>,
    bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
    shield: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
    star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
    chev: <path d="M9 5l7 7-7 7" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[name]}</svg>;
}

/** 공고에 붙는 배지 */
export function jobBadges(job: { date: string; start: string; end: string; hourlyWage: number; headcount: number }): { text: string; cls: string }[] {
  const out: { text: string; cls: string }[] = [];
  const todayIso = kstDate();
  const mins = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const len = mins(job.end) - mins(job.start);
  if (job.date === todayIso) out.push({ text: '오늘', cls: 'rose' });
  if (job.hourlyWage >= 12_000) out.push({ text: '시급 높음', cls: 'sun' });
  if (len > 0 && len <= 180) out.push({ text: '짧게 3시간 이하', cls: 'sky' });
  if (mins(job.start) < 9 * 60) out.push({ text: '아침 일찍', cls: 'violet' });
  if (job.headcount >= 2) out.push({ text: `${job.headcount}명 모집`, cls: 'gray' });
  return out.slice(0, 3);
}
