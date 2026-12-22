import { Brand, DayScene } from '../../components/Brand';
import { toKorean } from '../../data/errors';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DISCLOSURE } from '../../domain/disclosure';
import { live, peekNext } from '../../data';
import { TaskIcon, useOnce } from '../../components/ui';
import { signInWithKakao } from '../../data/supabase';
import { isToss } from '../../platform';

// TODO(auth): 카카오 로그인 또는 문자 인증으로 교체. 지금은 화면 흐름만.
export default function Start() {
  const nav = useNavigate();
  if (isToss) return <TossStart />;
  if (live) return <KakaoStart />;
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [agree, setAgree] = useState(false);
  const phoneOk = /^010-?\d{4}-?\d{4}$/.test(phone.trim());

  return (
    <div className="phone" style={{ background: 'var(--paper)' }}>
      <Hero />
      <form
        className="sheet"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sent) setSent(true);
          else if (!verified) setVerified(true);
          else nav('/s/jobs');
        }}
      >
        <label className="field">
          휴대폰 번호
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        {sent && (
          <label className="field">
            문자로 받은 숫자 4개
            <input inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ fontSize: 28, letterSpacing: 6, textAlign: 'center' }} />
          </label>
        )}
        {verified && (
          <div style={{ border: '3px solid var(--line)', borderRadius: 18, padding: '14px 16px', background: 'var(--bg)' }}>
            <b>사장님께 보이는 내 기록</b>
            <ul style={{ margin: '6px 0', paddingLeft: '1.1em', fontSize: 17 }}>
              {DISCLOSURE.map((d) => (
                <li key={d.item}>{d.item}{d.basic ? '' : ' (구독 중인 가게만)'}</li>
              ))}
              <li>전화번호는 사장님이 확정한 뒤에만 보여요</li>
            </ul>
            <div className="small muted">사장님과 서로 남긴 평가는 누가 남겼는지 모르게 모아서만 보여요.</div>
            <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 700, marginTop: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 28, height: 28, accentColor: 'var(--main)' }} />
              위 내용을 읽었고 동의합니다
            </label>
          </div>
        )}
        <button className="big" type="submit" disabled={!phoneOk || (sent && code.length !== 4) || (verified && !agree)}>
          {!sent ? '인증 문자 받기' : !verified ? '확인' : '시작하기'}
        </button>
        {!phoneOk && phone.length > 3 && <p className="err" style={{ margin: 0 }}>010으로 시작하는 번호를 적어 주세요.</p>}
        <p className="muted center small" style={{ margin: 0 }}>
          처음이시면 이름·동네·하고 싶은 일만 골라 주시면 돼요 (1분)
        </p>
        <Link to="/o/post" className="center" style={{ color: 'var(--owner)', fontWeight: 700, padding: 8 }}>
          사장님이세요? 일손 구하러 가기
        </Link>
      </form>
    </div>
  );
}

const PROPS: { kind: 'kitchen' | 'build' | 'shop'; text: string }[] = [
  { kind: 'kitchen', text: '하루 2~4시간도 좋아요. 원하는 날만 골라요' },
  { kind: 'shop', text: '일한 기록이 쌓여 다음 일이 쉬워져요' },
  { kind: 'build', text: '계약서·급여 기록은 앱이 알아서' },
];

function Hero() {
  return (
    <div className="hero">
      <Brand size={30} />
      <h1>오늘 하루만 일하고,<br />오늘 하루만 부르고</h1>
      <div className="muted">집 근처 가게의 하루 일자리를 이어 드려요.</div>
      <DayScene />
      <div className="props">
        {PROPS.map((p) => (
          <div key={p.text} className="prop"><TaskIcon kind={p.kind} size={40} />{p.text}</div>
        ))}
      </div>
    </div>
  );
}

/** 카카오톡·네이버·인스타 같은 앱 안 브라우저는 로그인 저장이 잘 지워져요 */
function inAppBrowser(): 'kakao' | 'other' | null {
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua)) return 'other';
  return null;
}

/** 토스 앱인토스: 어떤 서비스인지 먼저 보여 주고, 버튼을 눌러야 토스 로그인이 떠요 (검수 기준) */
function TossStart() {
  const [err, setErr] = useState('');
  const [busy, once] = useOnce();
  const next = peekNext();
  const start = () => once(async () => {
    setErr('');
    try {
      const m = await import('../../data/toss');
      await m.signInWithToss();
      location.reload(); // 로그인된 상태로 처음부터 다시 그리기
    } catch (e) {
      setErr(toKorean(e as Error));
    }
  });
  return (
    <div className="phone" style={{ background: 'var(--paper)' }}>
      <Hero />
      <div className="sheet" style={{ marginTop: 'auto', position: 'sticky', bottom: 0 }}>
        {next && <div className="pill lgreen" style={{ alignSelf: 'center', fontSize: 15 }}>로그인하면 바로 이어서 할 수 있어요</div>}
        <button type="button" className="big" disabled={busy} onClick={start}>{busy ? '로그인하는 중…' : '토스로 시작하기'}</button>
        {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
        <p className="muted center small" style={{ margin: 0 }}>처음이시면 동네와 하고 싶은 일만 고르면 돼요 (1분)</p>
        <Link to="/legal/terms" className="center small muted">이용약관·개인정보처리방침 보기</Link>
      </div>
    </div>
  );
}

function KakaoStart() {
  const [err, setErr] = useState('');
  const inApp = inAppBrowser();
  const next = peekNext();
  return (
    <div className="phone" style={{ background: 'var(--paper)' }}>
      <Hero />
      <div className="sheet" style={{ marginTop: 'auto', position: 'sticky', bottom: 0 }}>
        {next && <div className="pill lgreen" style={{ alignSelf: 'center', fontSize: 15 }}>{next.startsWith('/o') ? '로그인하면 쓰던 공고를 이어서 올려요' : '로그인하면 바로 이어서 할 수 있어요'}</div>}
        <button type="button" className="big" style={{ background: '#FEE500', color: 'rgba(0,0,0,.85)', boxShadow: '0 6px 16px rgba(200,170,0,.3)' }} onClick={() => signInWithKakao().catch((e: Error) => setErr(toKorean(e)))}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1 1 .1 1.4.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" /></svg>
          카카오로 3초 만에 시작하기
        </button>
        {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
        <p className="muted center small" style={{ margin: 0 }}>처음이시면 이름·동네만 적으면 돼요 (1분)</p>
        {inApp && (
          <div className="card" style={{ gap: 8, boxShadow: 'none', background: 'var(--main-tint)' }}>
            <b>카톡 안에서 열면 로그인이 자주 풀려요</b>
            <div className="small">{inApp === 'kakao' ? '아래 버튼으로 크롬·사파리에서 열면 한 번만 로그인하면 돼요.' : '오른쪽 위 메뉴에서 "다른 브라우저로 열기"를 눌러 주세요.'}</div>
            {inApp === 'kakao' && <a className="ghost" href={`kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`}>크롬·사파리로 열기</a>}
          </div>
        )}
      </div>
    </div>
  );
}
