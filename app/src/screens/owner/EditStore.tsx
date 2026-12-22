import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, session } from '../../data';
import { toKorean } from '../../data/errors';
import { locate } from '../../data/position';
import { formatBizNo, normalizeBizNo, validBizNo } from '../../domain/bizno';
import { CATS } from '../../domain/options';
import type { Store } from '../../domain/types';
import { Back, Icon, Loading, useData, useOnce } from '../../components/ui';

/** 가게 정보 고치기: 이름·업종·주소·위치·사업자번호 */
export default function EditStore() {
  const nav = useNavigate();
  const loaded = useData(() => api.storeInfo(session.storeId), []);
  const locked = useData(() => api.hasUpcomingWork(session.storeId), []);
  const [f, setF] = useState<Store>();
  const [biz, setBiz] = useState('');
  const [moved, setMoved] = useState(false);
  const [err, setErr] = useState('');
  const [busy, once] = useOnce();
  useEffect(() => { if (loaded && !f) setF(loaded); }, [loaded, f]);
  if (!f || !loaded || locked === undefined) return <Loading owner />;

  const addressChanged = f.address.trim() !== loaded.address;
  const bizBad = !!biz.trim() && !validBizNo(biz);
  const ok = !!f.name.trim() && !!f.address.trim() && !bizBad;

  function saveHere() {
    setErr('');
    locate({ enableHighAccuracy: true, timeout: 10_000 }).then(
      (p) => { setF((x) => x && { ...x, lat: p.lat, lng: p.lng }); setMoved(true); },
      () => setErr('위치를 못 찾았어요. 위치 권한을 허용해 주세요.'),
    );
  }
  function save() {
    void once(async () => {
      setErr('');
      try {
        await api.updateStore(session.storeId, { name: f!.name.trim(), category: f!.category, ...(locked ? { address: loaded!.address, lat: loaded!.lat ?? f!.lat, lng: loaded!.lng ?? f!.lng } : { address: f!.address.trim(), lat: f!.lat, lng: f!.lng }), bizNo: biz.trim() ? formatBizNo(biz) : undefined });
        nav('/o/jobs', { replace: true });
      } catch (e) {
        setErr(toKorean(e));
      }
    });
  }

  const locBtn = (
    <button type="button" className="ghost" style={moved ? { borderColor: 'var(--owner)', background: 'var(--owner-tint)' } : undefined} onClick={saveHere}>
      <Icon name="pin" />{moved ? '새 위치를 받았어요. 아래 저장을 눌러 주세요' : loaded.lat == null ? '지금 가게에 있어요, 위치 저장' : '지금 가게에 있어요, 위치 다시 저장'}
    </button>
  );

  return (
    <div className="phone owner">
      <div className="top dusk">
        <Back to="/o/jobs">내 공고</Back>
        <h1 style={{ fontSize: 28 }}>가게 정보 고치기</h1>
      </div>
      <form className="body" onSubmit={(e) => { e.preventDefault(); if (ok) save(); }}>
        <div className="card" style={{ gap: 14 }}>
          <label className="field">가게 이름<input value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field">업종
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {[...(CATS.some(([c]) => c === f.category) ? [] : [f.category]), ...CATS.map(([c]) => c)].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <div className="card" style={{ gap: 12 }}>
          {locked ? (
            <>
              <b>가게 주소</b>
              <div>{loaded.address}</div>
              {loaded.lat == null && locBtn}
              <div className="small muted">확정된 근무가 남아 있어서 지금은 주소와 위치를 바꿀 수 없어요. 그 근무가 끝나거나 취소되면 바꿀 수 있어요.</div>
            </>
          ) : (
            <>
              <label className="field">가게 주소<input value={f.address} maxLength={120} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
              {locBtn}
              {f.lat == null ? <div className="small" style={{ fontWeight: 700 }}>아직 가게 위치가 없어요. 가게에 계실 때 눌러 주세요. 그전에는 일하시는 분이 출근 QR로만 출근할 수 있어요.</div> : addressChanged && !moved
                ? <p className="err small" style={{ margin: 0 }}>가게를 옮기셨다면 새 가게에서 위치도 다시 저장해 주세요. 그대로 두면 일하시는 분이 옛 위치에서만 출근할 수 있어요.</p>
                : <div className="small muted">일하시는 분은 이 위치 200m 안에서 출근 버튼을 누를 수 있어요.</div>}
            </>
          )}
        </div>
        <div className="card" style={{ gap: 12 }}>
          <label className="field">사업자등록번호 <span className="small muted" style={{ fontWeight: 400 }}>(바뀌었거나 잘못 적었을 때만)</span>
            <input value={biz} onChange={(e) => setBiz(e.target.value)} inputMode="numeric" placeholder="000-00-00000" />
          </label>
          {bizBad && <p className="err small" style={{ margin: 0 }}>{normalizeBizNo(biz).length < 10 ? '숫자 10자리를 모두 적어 주세요.' : '사업자등록번호가 맞지 않아요. 다시 확인해 주세요.'}</p>}
          <div className="small muted">비워 두면 등록한 번호가 그대로예요. 다른 번호로 바꾸거나 가게 이름을 바꾸면 사업자 확인을 다시 받을 수 있어요. 번호가 맞는데 확인이 안 됐다면 고객센터로 알려 주세요.</div>
        </div>
        {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
        <button className="big dusk" type="submit" disabled={!ok || busy}>{busy ? '저장하는 중…' : '저장'}</button>
      </form>
    </div>
  );
}
