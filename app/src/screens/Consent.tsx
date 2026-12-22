import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { agreeTerms, session, takeNext } from '../data';
import { toKorean } from '../data/errors';
import { Icon } from '../components/ui';
import { ConsentList, allConsented } from './Legal';

/** 약관 도입 전에 가입했거나 약관이 바뀐 분: 한 번만 동의받고 하던 일로 돌아가요 */
export default function Consent() {
  const nav = useNavigate();
  const owner = session.role === 'owner';
  const [checked, setChecked] = useState<string[]>([]);
  const [err, setErr] = useState('');
  async function go() {
    setErr('');
    try {
      await agreeTerms();
      nav(takeNext() ?? (owner ? '/o/today' : '/s/jobs'), { replace: true });
    } catch (e) {
      setErr(toKorean(e));
    }
  }
  return (
    <div className={`phone${owner ? ' owner' : ''}`} style={{ background: 'var(--paper)' }}>
      <div className="body" style={{ gap: 16, paddingTop: 36 }}>
        <span className="icon-tile lg" style={{ background: owner ? 'var(--owner-tint)' : 'var(--main-tint)', color: owner ? 'var(--owner)' : 'var(--main)' }}>
          <Icon name="shield" size={38} />
        </span>
        <h1 style={{ fontSize: 26 }}>약관을 한 번만<br />확인해 주세요</h1>
        <div className="muted">하루일손 이용약관과 개인정보처리방침이 새로 생겼어요. 내 정보를 어떻게 쓰고 지키는지 적어 두었어요.</div>
        <ConsentList checked={checked} onChange={setChecked} accent={owner ? 'var(--owner)' : 'var(--main)'} />
        {err && <p role="alert" className="err">{err}</p>}
      </div>
      <div className="foot">
        <button className={`big${owner ? ' dusk' : ''}`} type="button" disabled={!allConsented(checked)} onClick={go}>동의하고 계속하기</button>
        {!allConsented(checked) && <p className="small muted center" style={{ margin: 0 }}>위 약관에 모두 동의하면 계속할 수 있어요</p>}
      </div>
    </div>
  );
}
