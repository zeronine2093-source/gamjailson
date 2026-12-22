import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { NEXT_KEY, confirmIdentity, identityReady, myIdentity, readRedirectResult, startIdentity, type IdentityStatus } from '../data/identity';

/**
 * 가입 다음 단계: 휴대폰 본인인증 (포트원 V2, src/data/identity.ts).
 * 지금은 포트원 테스트 채널이라 요금이 없고 가짜 정보로 끝나요. 정식 오픈 직전에 실제 채널로 바꿔요.
 * 포트원 값(VITE_PORTONE_*)이 없으면 예전처럼 "정식 오픈 때 열려요" 안내만 보여요.
 */
export default function Verify() {
  const nav = useNavigate();
  const [q] = useSearchParams();
  const next = q.get('next') || sessionStorage.getItem(NEXT_KEY) || '/s/jobs';
  const owner = next.startsWith('/o');
  const ready = identityReady();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notOpen, setNotOpen] = useState(false);
  const [done, setDone] = useState<IdentityStatus | null>(null);
  const handled = useRef(false);

  const go = () => {
    sessionStorage.removeItem(NEXT_KEY);
    nav(next, { replace: true });
  };

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    // 휴대폰: 인증 화면에서 돌아온 경우
    const back = readRedirectResult();
    if (back) {
      if (back.code || !back.identityVerificationId) {
        setError(/cancel|취소/i.test(`${back.code} ${back.message}`) ? '인증을 취소했어요. 다시 하시려면 아래 버튼을 눌러 주세요' : (back.message || '인증하지 못했어요'));
        return;
      }
      setBusy(true);
      confirmIdentity(back.identityVerificationId).then(async (r) => {
        setBusy(false);
        if (r.ok) setDone(await myIdentity());
        else setError(r.message);
      });
      return;
    }
    myIdentity().then((s) => s && setDone(s)).catch(() => {});
  }, []);

  const start = async () => {
    if (!ready) { setNotOpen(true); return; }
    setBusy(true);
    setError('');
    try {
      const r = await startIdentity(next);
      if (r.ok) setDone((await myIdentity()) ?? { verifiedAt: new Date().toISOString(), test: r.test });
      else if (!r.cancelled || r.message) setError(r.message);
    } catch {
      setError('인증 창을 열지 못했어요. 잠시 뒤 다시 해 주세요');
    } finally {
      setBusy(false);
    }
  };

  const accent = owner ? 'var(--owner)' : 'var(--main)';
  const tint = owner ? 'var(--owner-tint)' : 'var(--main-tint)';

  return (
    <div className={`phone${owner ? ' owner' : ''}`} style={{ background: 'var(--paper)' }}>
      <div style={{ height: 4, background: accent }} />
      <div className="body" style={{ gap: 18, paddingTop: 36 }}>
        <span className="icon-tile lg" style={{ background: tint, color: accent }}>
          <Icon name="shield" size={38} />
        </span>
        {done ? (
          <>
            <h1 style={{ fontSize: 26 }}>본인인증이<br />끝났어요</h1>
            <div className="muted">본인이 맞는지 확인했어요. 이제 바로 시작하시면 돼요.</div>
            {done.test && (
              <div className="card" style={{ background: 'var(--sun-tint)', borderColor: '#f6e3a6', boxShadow: 'none' }}>
                <b>지금은 시험 인증이에요</b>
                <div className="small muted">시범 운영 중이라 요금 없는 시험 방식으로 확인했어요. 정식 오픈 때 한 번 더 부탁드릴게요.</div>
              </div>
            )}
          </>
        ) : (
          <>
            <h1 style={{ fontSize: 26 }}>{next === '/s/me' ? <>본인인증을<br />한 번만 해 주세요</> : <>가입 완료!<br />본인인증을 한 번만 해 주세요</>}</h1>
            <div className="muted">다른 사람이 내 이름으로 가입하지 못하게 막는 데 써요.</div>
            <div className="card" style={{ gap: 10 }}>
              {['휴대폰으로 1분이면 끝나요', '만 18세 이상인지, 한 사람이 여러 번 가입하지 않았는지 확인해요', '인증한 정보는 다른 회원에게 보이지 않아요'].map((t) => (
                <div key={t} style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ color: 'var(--leaf)' }}><Icon name="shield" size={18} /></span>{t}</div>
              ))}
            </div>
            {busy && <div className="card" style={{ boxShadow: 'none' }}><b>인증 결과를 확인하고 있어요…</b></div>}
            {error && (
              <div className="card" role="alert" style={{ background: '#fdecea', borderColor: '#f5c2bc', boxShadow: 'none' }}>
                <b>{error}</b>
              </div>
            )}
            {notOpen && (
              <div className="card" style={{ background: 'var(--sun-tint)', borderColor: '#f6e3a6', boxShadow: 'none' }}>
                <b>본인인증은 정식 오픈 때 열려요</b>
                <div className="small muted">지금은 시범 운영 중이라 바로 시작하셔도 돼요. 열리면 알려 드릴게요.</div>
              </div>
            )}
          </>
        )}
      </div>
      <div className="foot">
        {done || notOpen ? (
          <button className={`big${owner ? ' dusk' : ''}`} type="button" onClick={go}>시작하기</button>
        ) : (
          <>
            <button className={`big${owner ? ' dusk' : ''}`} type="button" onClick={start} disabled={busy}>
              {busy ? '확인하는 중…' : error ? '다시 인증하기' : '휴대폰 본인인증 하기'}
            </button>
            <button className="link" type="button" onClick={go}>나중에 하기</button>
          </>
        )}
      </div>
    </div>
  );
}
