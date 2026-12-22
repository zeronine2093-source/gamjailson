import { toKorean } from '../../data/errors';
import { mapUrl, workPlace } from '../../domain/place';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data';
import { locateForCheckIn } from '../../data/position';
import { isToss } from '../../platform';
import { CHECKIN_RADIUS_M, distanceMeters } from '../../domain/geo';
import { wa } from '../../domain/josa';
import { startOf } from '../../domain/cancel';
import { Back, Loading, dayLabel, clock, hoursLabel, timeRange, useData, useOnce } from '../../components/ui';
import { ContractView } from '../../components/ContractView';

/** 출근 버튼이 열리는 때 (시작 몇 분 전부터) */
const CHECKIN_EARLY_MIN = 30;
/** 출근을 잘못 눌렀을 때 되돌릴 수 있는 시간. 그 뒤엔 일한 기록이 지워지지 않게 막아요 */
const UNDO_MIN = 10;
/** 끝나기 이만큼보다 일찍 퇴근을 누르면 한 번 더 물어봐요 */
const EARLY_LEAVE_MIN = 10;

export default function Work() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useData(() => api.getApplication(id), [id]);
  const contract = useData(() => api.contract(id), [id]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, once] = useOnce();
  const [early, setEarly] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!s) return <Loading />;
  const { application: a, view: { job, store } } = s;
  const place = workPlace(job, store);
  // 서버도 같은 규칙이에요: 시작 30분 전부터 끝날 때까지
  const opens = new Date(startOf(job.date, job.start).getTime() - CHECKIN_EARLY_MIN * 60_000);
  const ends = startOf(job.date, job.end);
  const now = new Date();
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
        pos = await locateForCheckIn();
      } catch (e) {
        setMsg(`${toKorean(e)}${isToss ? '' : ` 계속 안 되면 ${place.site ? '사장님 휴대폰의' : '가게에 붙은'} 출근 QR을 찍어 주세요.`}`);
        return;
      }
      const d = distanceMeters(pos, { lat: place.lat!, lng: place.lng! });
      const where = place.site ? '현장' : '가게';
      if (d > CHECKIN_RADIUS_M) setMsg(`${wa(where)} ${d >= 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'} 떨어져 있어요. 도착하시면 다시 눌러 주시거나, 출근 QR을 찍어 주세요.`);
      else await api.checkIn(a.id, 'location', pos);
    } catch (e) {
      setMsg(toKorean(e));
    } finally {
      setBusy(false);
    }
  }

  const leave = () => once(async () => { await api.checkOut(a.id); nav(`/s/done/${a.id}`, { replace: true }); });
  const worked = a.checkInAt ? Math.max(0, Math.round((Date.now() - new Date(a.checkInAt).getTime()) / 60_000)) : 0;

  return (
    <div className="phone">
      <div className="top white">
        <Back to="/s/shifts">내 일정</Back>
        <h1 style={{ fontSize: 30 }}>{store.name} · {job.task}</h1>
        <div className="muted">{timeRange(job.start, job.end)}</div>
      </div>
      {a.status === 'confirmed' && !a.contractAgreedAt && contract && now < ends && (
        <div className="body">
          <h2 style={{ fontSize: 26 }}>출근 전에 계약서를 확인해 주세요</h2>
          <p className="muted" style={{ margin: 0 }}>{dayLabel(job.date)} 하루 일하는 조건이에요. 앱에 보관돼서 언제든 다시 볼 수 있어요.</p>
          <ContractView c={contract} />
          <button className="big" type="button" disabled={saving} onClick={() => once(async () => { await api.agreeContract(a.id); })}>내용 확인했어요, 동의합니다</button>
        </div>
      )}
      {a.status === 'confirmed' && a.contractAgreedAt && now < opens && (
        <div className="body center" style={{ gap: 16 }}>
          <h2 style={{ fontSize: 28, marginTop: 12 }}>준비 끝! 계약서에 동의하셨어요</h2>
          <p style={{ margin: 0 }}><b>{dayLabel(job.date)} {clock(opens.toISOString())}</b>부터 이 화면에서 출근할 수 있어요.</p>
          <p className="small muted" style={{ margin: 0 }}>시작 {CHECKIN_EARLY_MIN}분 전부터 버튼이 열려요. 전날 저녁과 1시간 전에 {isToss ? '하루일손 알림함에 ' : ''}알려 드릴게요.</p>
          <a className="ghost" href={mapUrl(place, store.name)} target="_blank" rel="noreferrer" style={{ width: '100%' }}>가는 길 미리 보기</a>
          <Link className="ghost" to={`/contract/${a.id}`} style={{ width: '100%' }}>근로계약서 다시 보기</Link>
        </div>
      )}
      {a.status === 'confirmed' && now >= ends && (
        <div className="body center" style={{ gap: 16 }}>
          <h2 style={{ fontSize: 28, marginTop: 12 }}>근무 시간이 끝났어요</h2>
          <p style={{ margin: 0 }}>출근 기록이 남지 않았어요. 일하셨다면 사장님께 전화하시고, 운영자에게도 알려 주세요.</p>
          <Link className="ghost" to={`/report?t=application&id=${a.id}&k=inquiry&r=senior`} style={{ width: '100%' }}>운영자에게 알리기</Link>
        </div>
      )}
      {a.status === 'confirmed' && a.contractAgreedAt && now >= opens && now < ends && (
        <div className="body center" style={{ gap: 20 }}>
          <h2 style={{ fontSize: 30, marginTop: 12 }}>{place.site ? '현장에 도착하셨나요?' : '가게에 도착하셨나요?'}</h2>
          {place.site && <div className="small muted">{place.address}</div>}
          {canGps ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{place.site ? '현장' : '가게'} 근처에 계시면 아래 버튼만 누르시면 돼요</p>
              <button className="round" type="button" onClick={byLocation} disabled={busy}>{busy ? '확인 중' : '출근'}</button>
            </>
          ) : (
            <p style={{ margin: 0, fontWeight: 700 }}>{place.site ? '이 현장은 사장님 휴대폰에 띄운 출근 QR로 출근해요' : '이 가게는 출근 QR을 찍어서 출근해요. QR이 안 보이면 사장님께 물어보세요'}</p>
          )}
          {msg && <p className="err" style={{ margin: 0 }} role="alert">{msg}</p>}
          {isToss && <button className="ghost" type="button" style={{ width: '100%' }} onClick={scan}>📷 {place.site ? '사장님 휴대폰' : '가게'} QR 찍고 출근하기</button>}
          {!isToss && <div className="card" style={{ width: '100%', flexDirection: 'row', gap: 12, alignItems: 'center', textAlign: 'left', boxShadow: 'none' }}>
            <span style={{ fontSize: 30, flex: 'none' }}>📷</span>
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
          {early ? (
            <div className="card" role="alert" style={{ width: '100%', background: 'var(--sun-tint)', border: 'none' }}>
              <b>아직 끝날 시간({job.end})이 아니에요</b>
              <div className="small">지금 퇴근하면 되돌릴 수 없어요. 사장님과 이야기하셨나요?</div>
              <div className="grid2">
                <button className="ghost" type="button" onClick={() => setEarly(false)}>계속 일할게요</button>
                <button className="ghost" type="button" disabled={saving} style={{ borderColor: 'var(--owner)', color: 'var(--owner)' }} onClick={leave}>네, 퇴근할게요</button>
              </div>
            </div>
          ) : (
            <button className="big dusk" type="button" disabled={saving} onClick={() => (now.getTime() < ends.getTime() - EARLY_LEAVE_MIN * 60_000 ? setEarly(true) : leave())} style={{ minHeight: 72, fontSize: 28 }}>
              일 끝났어요, 퇴근하기
            </button>
          )}
          {worked < UNDO_MIN && !early && <button className="link" type="button" disabled={saving} onClick={() => once(async () => { await api.undoCheckIn(a.id); })}>출근을 잘못 눌렀어요</button>}
        </div>
      )}
      {a.status !== 'confirmed' && a.status !== 'checked_in' && (
        <div className="body"><p>이 일은 지금 출근할 수 없어요.</p></div>
      )}
    </div>
  );
}
