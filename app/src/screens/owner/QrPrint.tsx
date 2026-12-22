import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { api, session } from '../../data';
import { MIN_HOURLY_WAGE } from '../../domain/wage';
import { won } from '../../domain/fees';
import { Back, useData } from '../../components/ui';
import { isToss } from '../../platform';

// 토스 안에서도 웹과 같은 QR을 만들어요 (한 장으로 카메라·토스 모두 출근)
const publicUrl = isToss ? import.meta.env.VITE_PUBLIC_URL : `${location.origin}${location.pathname}`;

const MONTH_HOURS = 209; // 주 40시간 + 주휴 8시간 기준 월 소정근로시간

/** 출근 QR 인쇄용 한 장: QR + 최저임금 고지 */
export default function QrPrint() {
  const store = useData(() => api.storeInfo(session.storeId), []);
  const loaded = useData(() => api.storeQr(session.storeId), []);
  const [fresh, setFresh] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const secret = fresh ?? loaded;
  const [img, setImg] = useState('');
  async function rotate() {
    setBusy(true);
    try {
      setFresh(await api.rotateStoreQr(session.storeId));
      setAsking(false);
    } finally {
      setBusy(false);
    }
  }
  const url = secret ? `${publicUrl}#/s/qr?c=${session.storeId}&k=${secret}` : '';
  useEffect(() => {
    if (url) QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: 'M' }).then(setImg);
  }, [url]);

  async function print() {
    localStorage.setItem('gamjailson-qr-printed', '1');
    if (__TOSS__) await (await import('../../data/toss')).saveFile('출근QR.png', 'image/png', img.split(',')[1]);
    else window.print();
  }

  return (
    <div className="phone owner qr-page">
      <div className="top brown no-print">
        <Back to="/o/today">오늘 근무</Back>
        <h1 style={{ fontSize: 26 }}>출근 QR 인쇄</h1>
        <div className="sub">A4 한 장으로 나와요. 가게 입구나 주방 벽에 붙여 두세요. 현장 일이면 이 화면을 일하시는 분께 보여 주면 돼요.</div>
      </div>
      <div className="body">
        <div className="print-sheet">
          <div className="ps-brand"><img src="./icon-192.png" alt="" width="40" height="40" />감자일손 출근 QR</div>
          <div className="ps-store">{store?.name ?? '…'}</div>
          {img ? <img className="ps-qr" src={img} alt="출근 QR" /> : <div className="ps-qr muted">만드는 중…</div>}
          <ol className="ps-how">
            <li>{isToss ? <>토스 하루일손의 오늘 일에서 <b>QR 찍고 출근하기</b>를 눌러 이 QR을 비춰요</> : <>휴대폰 <b>카메라</b>를 켜고 이 QR을 비춰요</>}</li>
            <li>{isToss ? <>휴대폰 카메라로 비췄다면 뜨는 링크를 눌러요</> : <>뜨는 링크를 누르면 <b>출근 완료</b></>}</li>
            <li>퇴근할 때는 앱에서 <b>퇴근하기</b>를 눌러요</li>
          </ol>
          <div className="ps-wage">
            <b>2027년 최저임금 안내</b>
            <div>시급 <b>{won(MIN_HOURLY_WAGE)}</b> · 월 환산 <b>{won(MIN_HOURLY_WAGE * MONTH_HOURS)}</b> ({MONTH_HOURS}시간 기준)</div>
            <div className="ps-note">최저임금법 제11조에 따라 사업주는 최저임금을 근로자가 쉽게 볼 수 있는 곳에 게시해야 해요.</div>
          </div>
        </div>
        <button className="big brown no-print" type="button" onClick={print} disabled={!img}>{isToss ? 'QR 그림 저장하기' : '인쇄하기 (PDF로 저장도 돼요)'}</button>
        <p className="small muted no-print" style={{ margin: 0 }}>QR은 우리 가게 전용이에요. 사진으로 찍어 다른 곳에 올리지 마세요.</p>
        <div className="card no-print" style={{ gap: 10 }}>
          <b>QR이 밖으로 퍼진 것 같나요?</b>
          <div className="small muted">새로 만들면 예전 QR(찍어 간 사진 포함)로는 더 이상 출근할 수 없어요. 새 QR을 다시 인쇄해 붙여 주세요.</div>
          {fresh && <div className="small" style={{ color: 'var(--leaf)', fontWeight: 700 }}>새 QR을 만들었어요. 위 종이를 다시 인쇄해 주세요.</div>}
          {!asking ? (
            <button className="ghost" type="button" onClick={() => setAsking(true)}>QR 새로 만들기</button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="ghost" type="button" onClick={() => setAsking(false)} disabled={busy} style={{ flex: 1 }}>그만두기</button>
              <button className="big brown" type="button" onClick={rotate} disabled={busy} style={{ flex: 1, minHeight: 52, fontSize: 18 }}>{busy ? '만드는 중…' : '네, 새로 만들어요'}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
