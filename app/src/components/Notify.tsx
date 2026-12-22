import { isToss } from '../platform';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, live } from '../data';
import { toKorean } from '../data/errors';
import { enablePush, pushState, pushSupport, sendTestPush, type PushState } from '../data/push';
import type { Role } from '../domain/types';
import type { AppNotification } from '../data/api';

/** 내 알림 + 30초마다 새로 확인 (화면이 보일 때만) */
export function useNotifications(role: Role) {
  const [list, setList] = useState<AppNotification[]>();
  useEffect(() => {
    let alive = true;
    const run = () => api.notifications(role).then((d) => alive && setList(d)).catch(() => {});
    run();
    const off = api.subscribe(run);
    const t = live ? setInterval(() => document.visibilityState === 'visible' && run(), 30_000) : undefined;
    const onFocus = () => run();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      off();
      if (t) clearInterval(t);
      window.removeEventListener('focus', onFocus);
    };
  }, [role]);
  return list;
}

/** 머리 영역의 종 버튼 (안 읽은 알림 수) */
export function Bell({ role, light }: { role: Role; light?: boolean }) {
  const list = useNotifications(role);
  const unread = list?.filter((n) => !n.readAt).length ?? 0;
  return (
    <Link to={`/alarms?r=${role}`} className="bell" aria-label={unread ? `알림 ${unread}개 안 읽음` : '알림'} style={{ color: light ? '#fff' : 'var(--brand-ink)', background: light ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.7)' }}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
      </svg>
      {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
    </Link>
  );
}

/** 휴대폰 알림 켜기 카드. compact: 다른 화면 중간에 넣는 작은 안내 (이미 켰으면 안 보여요) */
export function PushCard({ role, compact }: { role: Role; compact?: boolean }) {
  const support = pushSupport();
  const [state, setState] = useState<PushState>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState('');
  useEffect(() => { pushState().then(setState); }, []);
  if (!state || isToss) return null; // 토스 푸시를 연결하기 전에는 앱 안 알림함만
  if (compact && (state === 'on' || support === 'preview' || support === 'unsupported' || support === 'native' || localStorage.getItem('gamjailson-push-later') === '1')) return null;

  const what = role === 'senior' ? '확정되면, 그리고 출근 1시간 전에' : '새 지원자가 오거나 일손이 출근·퇴근하면';
  async function turnOn() {
    setBusy(true);
    setErr('');
    try {
      const s = await enablePush();
      setState(s);
      if (s === 'denied') setErr('알림이 막혀 있어요. 휴대폰 설정 → 앱(크롬) → 알림에서 감자일손을 허용해 주세요.');
    } catch (e) {
      setErr(toKorean(e as Error));
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setErr('');
    try {
      setSent((await sendTestPush()) ? '보냈어요. 몇 초 안에 휴대폰 알림이 떠요.' : '방금 보냈어요. 1분 뒤에 다시 해 주세요.');
    } catch (e) {
      setErr(toKorean(e as Error));
    }
  }

  let action;
  if (state === 'on') action = (
    <>
      <div className="pill lgreen" style={{ fontSize: 16 }}>✓ 이 휴대폰으로 알림을 받고 있어요</div>
      {!compact && <button className="ghost" type="button" onClick={test}>시험 알림 보내기</button>}
      {sent && <div className="small" style={{ fontWeight: 700 }}>{sent}</div>}
    </>
  );
  else if (support === 'ios-install') action = <div className="small">아이폰은 <b>홈 화면에 추가한 감자일손</b>에서만 알림을 받을 수 있어요. 사파리 아래 <b>공유 버튼 → 홈 화면에 추가</b>를 누른 뒤, 홈 화면의 감자일손을 열어 여기서 켜 주세요.</div>;
  else if (support === 'inapp') action = <div className="small">카카오톡 안에서는 알림을 받을 수 없어요. 오른쪽 위 <b>⋮ → 다른 브라우저로 열기</b>로 크롬·사파리에서 열어 주세요.</div>;
  else if (support === 'unsupported') action = <div className="small muted">이 브라우저는 휴대폰 알림을 지원하지 않아요. 크롬이나 사파리를 써 주세요. 알림은 앱 안 알림함에서도 볼 수 있어요.</div>;
  else if (support === 'native') action = <div className="small muted">앱 알림은 곧 켤 수 있어요. 그동안 알림은 앱 안 알림함에서 볼 수 있어요.</div>;
  else if (support === 'preview') action = <div className="small muted">예시 화면에서는 휴대폰 알림을 켤 수 없어요.</div>;
  else if (state === 'denied') action = <div className="small">알림이 막혀 있어요. 휴대폰 <b>설정 → 앱 → 크롬 → 알림</b>에서 허용한 뒤 다시 눌러 주세요.<button className="ghost" type="button" style={{ marginTop: 8, width: '100%' }} onClick={turnOn}>다시 해 보기</button></div>;
  else action = <button className={`big ${role === 'owner' ? 'brown' : ''}`} type="button" disabled={busy} onClick={turnOn}>{busy ? '켜는 중…' : '휴대폰 알림 켜기'}</button>;

  return (
    <div className="card push-card" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}>
        <span className="push-ico" aria-hidden="true">🔔</span>
        <div>
          <b style={{ fontSize: 19 }}>{compact ? '알림 받으실래요?' : '휴대폰 알림'}</b>
          <div className="small muted">{what} 휴대폰으로 알려 드려요. 무료예요.</div>
        </div>
      </div>
      {action}
      {err && <div role="alert" className="small" style={{ color: 'var(--err)', fontWeight: 700 }}>{err}</div>}
      {compact && state !== 'on' && <button className="link" type="button" onClick={() => { localStorage.setItem('gamjailson-push-later', '1'); setState('on'); }}>나중에 할게요</button>}
    </div>
  );
}

/** 카카오 알림톡·문자: 유료 계약 뒤에 켜요 (지금은 자리만) */
export function PaidChannels() {
  if (isToss) return null;
  const rows: [string, string][] = [
    ['카카오톡 알림톡', '카카오톡으로 확정·출근 안내를 받아요'],
    ['문자(SMS)', '스마트폰이 아니어도 문자로 받아요'],
  ];
  return (
    <div className="card" style={{ gap: 4 }}>
      <b>다른 방법으로 받기</b>
      {rows.map(([t, d]) => (
        <div key={t} className="row" style={{ minHeight: 58, borderTop: '1px solid var(--line)' }}>
          <span><b style={{ fontSize: 17 }}>{t}</b><span className="small muted" style={{ display: 'block' }}>{d}</span></span>
          <span className="pill gray">정식 오픈 때</span>
        </div>
      ))}
    </div>
  );
}

export function ago(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
