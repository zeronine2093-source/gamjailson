import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { api } from '../data';

/** api 를 부르고, 데이터가 바뀌면 다시 불러오는 훅 */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [data, setData] = useState<T>();
  useEffect(() => {
    let alive = true;
    const run = () => load().then((d) => alive && setData(d));
    run();
    const off = api.subscribe(run);
    return () => {
      alive = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return data;
}

const Chevron = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="back" to={to}>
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
  chart: <path d="M4 19h16M7 16V9M12 16V5M17 16v-4" />,
  doc: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h7" /></>,
};

export function TabBar({ items }: { items: { to: string; label: string; icon: keyof typeof icons }[] }) {
  return (
    <nav className="tabbar" aria-label="메뉴" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end className={({ isActive }) => (isActive ? 'active' : '')}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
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
  { to: '/o/post', label: '공고 올리기', icon: 'plus' as const },
  { to: '/o/today', label: '오늘 근무', icon: 'clock' as const },
  { to: '/o/jobs', label: '내 공고', icon: 'chart' as const },
  { to: '/o/docs', label: '서류함', icon: 'doc' as const },
];

export function timeRange(start: string, end: string) {
  return `${start} ~ ${end}`;
}

export function hoursLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

export function dayLabel(date: string) {
  const today = new Date().toISOString().slice(0, 10);
  const d = new Date(date + 'T00:00:00');
  const w = '일월화수목금토'[d.getDay()];
  if (date === today) return `오늘 (${w})`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w})`;
}

export function clock(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
