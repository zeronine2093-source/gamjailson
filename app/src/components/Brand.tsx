/** 하루일손 글자 이름표. 앱 아이콘과 따로 두어서 아이콘이 바뀌어도 그대로 써요 */
export function Brand({ size = 25, light, after }: { size?: number; light?: boolean; after?: string }) {
  return (
    <span className="brand" style={{ fontSize: size, color: light ? '#fff' : undefined }}>
      <span><span style={{ color: light ? 'var(--sun)' : 'var(--main)' }}>하루</span>일손{after && <span style={{ fontWeight: 600, opacity: 0.85 }}> {after}</span>}</span>
    </span>
  );
}

const pct = (hm: string) => {
  const m = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  return (m / 1440) * 100;
};

/** 하루 띠: 24시간 가운데 언제 일하는지 한눈에. 시간은 글자로도 적혀 있어서 화면 낭독기에는 읽히지 않아요 */
export function DayBar({ start, end, labels }: { start: string; end: string; labels?: boolean }) {
  const a = pct(start);
  const b = Math.max(a + 3, pct(end));
  return (
    <div className="daybar" aria-hidden="true">
      <div className="daybar-track"><span style={{ left: `${a}%`, width: `${Math.min(100, b) - a}%` }} /></div>
      {labels && <div className="daybar-label"><span>새벽</span><span>아침</span><span>낮</span><span>저녁</span><span>밤</span></div>}
    </div>
  );
}

/** 해가 뜨는 동네 그림 (첫 화면·빈 화면) */
export function DayScene({ small }: { small?: boolean }) {
  return (
    <svg className={`scene${small ? ' small' : ''}`} viewBox="0 0 360 150" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
      <circle cx="180" cy="104" r="86" fill="#ffc21f" opacity=".16" />
      <circle cx="180" cy="104" r="66" fill="#ffc21f" opacity=".28" />
      <circle cx="180" cy="104" r="46" fill="#ffc21f" />
      <g fill="#fff" opacity=".9"><rect x="34" y="34" width="58" height="14" rx="7" /><rect x="50" y="24" width="30" height="16" rx="8" /><rect x="268" y="44" width="52" height="13" rx="6.5" /><rect x="282" y="35" width="26" height="14" rx="7" /></g>
      <path d="M0 118q90-30 180-10t180-12v54H0z" fill="#ffd9b0" />
      {/* 가게 */}
      <g>
        <rect x="26" y="84" width="74" height="58" rx="4" fill="#fff" />
        <path d="M20 84l8-20h70l8 20z" fill="#f0602a" /><path d="M42 64h14l-3 20H39zM70 64h14l5 20H73z" fill="#fff" opacity=".85" />
        <rect x="36" y="98" width="28" height="20" rx="3" fill="#cdeaff" /><rect x="72" y="98" width="18" height="44" rx="3" fill="#8a4a24" />
      </g>
      <g>
        <rect x="258" y="78" width="78" height="64" rx="4" fill="#fff" />
        <path d="M252 78l8-20h74l8 20z" fill="#3b3a8f" /><path d="M275 58h14l-3 20h-14zM304 58h14l5 20h-16z" fill="#fff" opacity=".85" />
        <rect x="268" y="94" width="18" height="48" rx="3" fill="#8a4a24" /><rect x="296" y="94" width="30" height="22" rx="3" fill="#cdeaff" />
      </g>
      {/* 일하러 가는 두 사람 */}
      <g strokeLinecap="round" strokeWidth="7" fill="none">
        <circle cx="150" cy="93" r="9" fill="#f5c7a0" stroke="none" /><path d="M141 91a9 9 0 0 1 18 0z" fill="#e2492f" stroke="none" />
        <path d="M150 107v17" stroke="#1d7442" strokeWidth="13" /><path d="M148 130l-5 12M152 130l6 12" stroke="#33302b" />
        <circle cx="206" cy="95" r="9" fill="#f0bb92" stroke="none" /><path d="M197 93a9 9 0 0 1 18 0c-5-4-13-4-18 0z" fill="#5b5550" stroke="none" />
        <path d="M206 109v16" stroke="#c2410c" strokeWidth="13" /><path d="M204 131l-6 11M208 131l5 11" stroke="#33302b" />
      </g>
      <path d="M0 142h360v8H0z" fill="#e9b98a" />
    </svg>
  );
}
