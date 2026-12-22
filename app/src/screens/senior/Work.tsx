import { toKorean } from '../../data/errors';
import { workPlace } from '../../domain/place';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data';
import { locate } from '../../data/position';
import { isToss } from '../../platform';
import { CHECKIN_RADIUS_M, distanceMeters } from '../../domain/geo';
import { Back, Loading, clock, hoursLabel, timeRange, useData, useOnce } from '../../components/ui';
import { ContractView } from '../../components/ContractView';

const here = () => locate({ enableHighAccuracy: true, timeout: 10_000 });

export default function Work() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useData(() => api.getApplication(id), [id]);
  const contract = useData(() => api.contract(id), [id]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, once] = useOnce();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!s) return <Loading />;
  const { application: a, view: { job, store } } = s;
  const place = workPlace(job, store);
  const canGps = place.lat != null && place.lng != null;

  async function scan() {
    if (!__TOSS__) return;
    setMsg('');
    try {
      nav(await (await import('../../data/toss')).scanStoreQr());
    } catch (e) {
      setMsg(toKorean(e));
    }
  }
  async function byLocation() {
    setBusy(true);
    setMsg('');
    try {
      let pos;
      try {
        pos = await here();
      } catch {
        setMsg('위치를 찾지 못했어요. 가게 입구의 QR을 찍어 주세요.');
        return;
      }
      const d = distanceMeters(pos, { lat: place.lat!, lng: place.lng! });
      const where = place.site ? '현장' : '가게';
      if (d > CHECKIN_RADIUS_M) setMsg(`${where}와 ${d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'} 떨어져 있어요. 도착하시면 다시 눌러 주시거나, 출근 QR을 찍어 주세요.`);
      else await api.checkIn(a.id, 'location');
    } catch (e) {
      setMsg(toKorean(e));
    } finally {
      setBusy(false);
    }
  }

  const worked = a.checkInAt ? Math.max(0, Math.round((Date.now() - new Date(a.checkInAt).getTime()) / 60_000)) : 0;

  return (
    <div className="phone">
      <div className="top white">
        <Back to="/s/shifts">내 일정</Back>
        <h1 style={{ fontSize: 30 }}>{store.name} · {job.task}</h1>
        <div className="muted">{timeRange(job.start, job.end)}</div>
      </div>
      {a.status === 'confirmed' && !a.contractAgreedAt && contract && (
        <div className="body">
          <h2 style={{ fontSize: 26 }}>출근 전에 계약서를 확인해 주세요</h2>
          <p className="muted" style={{ margin: 0 }}>오늘 하루 일하는 조건이에요. 앱에 보관돼서 언제든 다시 볼 수 있어요.</p>
          <ContractView c={contract} />
          <button className="big" type="button" disabled={saving} onClick={() => once(async () => { await api.agreeContract(a.id); })}>내용 확인했어요, 동의합니다</button>
        </div>
      )}
      {a.status === 'confirmed' && a.contractAgreedAt && (
        <div className="body center" style={{ gap: 20 }}>
          <h2 style={{ fontSize: 30, marginTop: 12 }}>{place.site ? '현장에 도착하셨나요?' : '가게에 도착하셨나요?'}</h2>
          {place.site && <div className="small muted">{place.address}</div>}
          {canGps ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{place.site ? '현장' : '가게'} 근처에 계시면 아래 버튼만 누르시면 돼요</p>
              <button className="round" type="button" onClick={byLocation} disabled={busy}>{busy ? '확인 중' : '출근'}</button>
            </>
          ) : (
            <p style={{ margin: 0, fontWeight: 700 }}>이 현장은 사장님 휴대폰에 띄운 출근 QR로 출근해요</p>
          )}
          {msg && <p className="err" style={{ margin: 0 }} role="alert">{msg}</p>}
          {isToss && <button className="ghost" type="button" style={{ width: '100%' }} onClick={scan}>📷 {place.site ? '사장님 휴대폰' : '가게'} QR 찍고 출근하기</button>}
          {!isToss && <div className="card" style={{ width: '100%', flexDirection: 'row', gap: 12, alignItems: 'center', textAlign: 'left', boxShadow: 'none' }}>
            <span style={{ fontSize: 30 }}>📷</span>
            <div className="small">{canGps ? '위치가 안 잡히면 ' : ''}<b>휴대폰 카메라</b>로 {place.site ? '사장님 휴대폰 화면의' : '가게에 붙은'} <b>하루일손 출근 QR</b>을 비추고, 뜨는 링크를 눌러 주세요.</div>
          </div>}
        </div>
      )}
      {a.status === 'checked_in' && (
        <div className="body center" style={{ gap: 18 }}>
          <span className="pill lgreen" style={{ alignSelf: 'center', marginTop: 12 }}>{clock(a.checkInAt)} 출근했어요</span>
          <h2 style={{ fontSize: 30 }}>수고 많으세요!</h2>
          <div className="card" style={{ width: '100%', border: 'none' }}>
            <div className="muted">지금까지 일한 시간</div>
            <div className="num" style={{ fontSize: 52, color: 'var(--leaf)' }}>{hoursLabel(worked)}</div>
            <div className="small muted">{job.end}에 끝나요. 일이 끝나면 아래 버튼을 눌러 주세요.</div>
          </div>
          <button className="big dusk" type="button" disabled={saving} onClick={() => once(async () => { await api.checkOut(a.id); nav(`/s/done/${a.id}`, { replace: true }); })} style={{ minHeight: 72, fontSize: 28 }}>
            일 끝났어요, 퇴근하기
          </button>
          <button className="link" type="button" onClick={() => api.undoCheckIn(a.id)}>잘못 눌렀어요</button>
        </div>
      )}
      {a.status !== 'confirmed' && a.status !== 'checked_in' && (
        <div className="body"><p>이 일은 지금 출근할 수 없어요.</p></div>
      )}
    </div>
  );
}
