import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { live, session, withdrawAccount } from '../data';
import { toKorean } from '../data/errors';
import { resetMock } from '../data/mockApi';
import { Back, Icon } from '../components/ui';
import { REQUEST_FORM } from '../legal/docs';
import { isToss } from '../platform';

/** 회원 탈퇴: 스토어(구글·애플) 규정상 앱 안에서 바로 할 수 있어야 해요 */
export default function Withdraw() {
  const nav = useNavigate();
  const owner = session.role === 'owner';
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  async function go() {
    setErr('');
    setBusy(true);
    try {
      if (session.preview) { setDone(true); return; } // 관리자 미리보기: 아무것도 지우지 않아요
      if (live) await withdrawAccount();
      else resetMock();
      setDone(true);
    } catch (e) {
      setErr(toKorean(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="phone" style={{ background: 'var(--paper)' }}>
        <div className="celebrate" style={{ flex: 1, justifyContent: 'center' }}>
          <h1 style={{ fontSize: 26 }}>탈퇴했어요</h1>
          <div className="muted">그동안 하루일손을 써 주셔서 고마워요.<br />다시 오시면 언제든 새로 가입할 수 있어요.</div>
        </div>
        <div className="foot">
          <button className="big" type="button" onClick={() => { nav('/', { replace: true }); location.reload(); }}>처음 화면으로</button>
        </div>
      </div>
    );
  }

  const gone = [isToss ? '로그인 계정과 토스 연결' : '로그인 계정과 카카오 연결', '휴대폰 번호', owner ? '앞으로의 공고 (모두 마감돼요)' : '나이대·사는 곳·관심 일·해 본 일', '확정 전 신청과 정식 채용 제안'];
  const kept = ['근로계약서·출퇴근·급여 기록과 거기 적힌 이름은 근로기준법에 따라 3년 보관한 뒤 지워요', '평가는 누가 남겼는지 모르는 집계로만 남아요'];

  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className="top" style={{ paddingBottom: 6 }}>
        <Back to={owner ? '/o/docs' : '/s/me'}>{owner ? '서류함' : '내 정보'}</Back>
        <h1 style={{ fontSize: 28 }}>회원 탈퇴</h1>
      </div>
      <div className="body">
        <div className="card">
          <b>바로 지워지는 것</b>
          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>{gone.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="card">
          <b>법 때문에 남는 것</b>
          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>{kept.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="note-green small" style={{ display: 'flex', gap: 10 }}>
          <Icon name="clock" size={22} />
          <span>앞으로 할 근무나 진행 중인 근무가 있으면 먼저 마치거나 취소해 주세요. 상대방이 기다리고 있어요.</span>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ width: 26, height: 26, accentColor: 'var(--err)' }} />
          위 내용을 확인했고, 탈퇴할게요
        </label>
        {err && <p role="alert" className="err">{err}</p>}
        <div className="small muted">문제가 있으면 {isToss ? <Link to={`/help?r=${owner ? 'owner' : 'senior'}`}>고객센터</Link> : <a href={REQUEST_FORM} target="_blank" rel="noopener">요청서</a>}로 알려 주세요.</div>
      </div>
      <div className="foot">
        <button className="big" type="button" disabled={!sure || busy} style={{ background: sure ? 'var(--err)' : undefined, boxShadow: 'none' }} onClick={go}>
          {busy ? '처리 중…' : '탈퇴하기'}
        </button>
      </div>
    </div>
  );
}
