import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, session } from '../../data';
import { toKorean } from '../../data/errors';

/** 휴대폰 카메라로 가게 QR을 찍으면 열리는 화면: 바로 출근 처리 */
export default function QrCheckin() {
  const nav = useNavigate();
  const { search } = useLocation();
  const [err, setErr] = useState('');
  const once = useRef(false);
  const go = useCallback(() => {
    setErr('');
    const q = new URLSearchParams(search);
    const c = q.get('c') ?? '';
    const k = q.get('k') ?? '';
    api
      .checkInByQr(session.seniorId, c, k)
      .then((id) => nav(`/s/work/${id}`, { replace: true }))
      .catch((e: Error) => setErr(toKorean(e)));
  }, [search, nav]);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    go();
  }, [go]);
  return (
    <div className="phone">
      <div className="body">
        <div className="celebrate">
          <div className="big-emoji">{err ? '🤔' : '📷'}</div>
          <h1 style={{ fontSize: 26 }}>{err ? '출근하지 못했어요' : '출근 확인 중…'}</h1>
          {err && <div className="muted">{err}</div>}
        </div>
      </div>
      {err && (
        <div className="foot">
          <button className="ghost" type="button" onClick={go}>다시 해 보기</button>
          <button className="big" type="button" onClick={() => nav('/s/shifts')}>{/계약서/.test(err) ? '계약서 동의하러 가기' : '내 일정 보기'}</button>
        </div>
      )}
    </div>
  );
}
