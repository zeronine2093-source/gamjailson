import { toKorean } from '../../data/errors';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DISCLOSURE } from '../../domain/disclosure';
import { live } from '../../data';
import { signInWithKakao } from '../../data/supabase';

// TODO(auth): 카카오 로그인 또는 문자 인증으로 교체. 지금은 화면 흐름만.
export default function Start() {
  const nav = useNavigate();
  if (live) return <KakaoStart />;
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [agree, setAgree] = useState(false);
  const phoneOk = /^010-?\d{4}-?\d{4}$/.test(phone.trim());

  return (
    <div className="phone" style={{ background: 'var(--yolk)' }}>
      <div className="top" style={{ paddingTop: 48 }}>
        <div style={{ font: '28px Jua, sans-serif' }}>감자일손</div>
        <h1 style={{ fontSize: 40 }}>
          집 근처에서,
          <br />
          원하는 시간만큼
        </h1>
        <p style={{ margin: 0 }}>휴대폰 번호만 있으면 시작할 수 있어요.</p>
      </div>
      <form
        className="body"
        style={{ marginTop: 'auto', flex: 'none', background: 'var(--paper)', borderRadius: '28px 28px 0 0', padding: '28px 24px 36px', gap: 16 }}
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
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 28, height: 28, accentColor: 'var(--leaf)' }} />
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

function KakaoStart() {
  const [err, setErr] = useState('');
  return (
    <div className="phone" style={{ background: 'var(--yolk)' }}>
      <div className="top" style={{ paddingTop: 48 }}>
        <div style={{ font: '28px Jua, sans-serif' }}>감자일손</div>
        <h1 style={{ fontSize: 40 }}>
          집 근처에서,
          <br />
          원하는 시간만큼
        </h1>
        <p style={{ margin: 0 }}>카카오톡 계정으로 바로 시작해요.</p>
      </div>
      <div className="body" style={{ marginTop: 'auto', flex: 'none', background: 'var(--paper)', borderRadius: '28px 28px 0 0', padding: '28px 24px 36px', gap: 16 }}>
        <button type="button" className="big" style={{ background: '#FEE500', color: 'rgba(0,0,0,.85)' }} onClick={() => signInWithKakao().catch((e: Error) => setErr(toKorean(e)))}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" style={{ marginRight: 10 }}><path fill="#000" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1 1 .1 1.4.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" /></svg>
          카카오로 시작하기
        </button>
        {err && <p className="err" style={{ margin: 0 }}>{err}</p>}
        <p className="muted center small" style={{ margin: 0 }}>처음이시면 이름·동네·하고 싶은 일만 골라 주시면 돼요 (1분)</p>
      </div>
    </div>
  );
}
