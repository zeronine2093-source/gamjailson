import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, session } from '../data';
import type { MyProfile } from '../data/api';
import { toKorean } from '../data/errors';
import { AGES, MAX_WANTS, REGIONS, WANTS, phoneOk } from '../domain/options';
import { cityOf } from '../domain/region';
import { Back, Loading, TaskIcon, useData, useOnce } from '../components/ui';

/** 내 정보 고치기: 이름·연락처, 일하는 분은 나이대·사는 곳·관심 업무·해 본 일까지 */
export default function EditProfile() {
  const owner = useSearchParams()[0].get('r') === 'owner';
  const nav = useNavigate();
  const back = owner ? '/o/docs' : '/s/me';
  const uid = owner && session.storeId === 'store-1' ? 'owner-1' : session.seniorId; // 예시 데이터에서는 사장님 계정이 따로예요
  const loaded = useData(() => api.myProfile(uid), [uid]);
  const [f, setF] = useState<MyProfile>();
  const [city, setCity] = useState('서울');
  const [err, setErr] = useState('');
  const [busy, once] = useOnce();
  // 쓰던 내용이 다시 불러오기로 지워지지 않게 처음 한 번만 채워요
  useEffect(() => {
    if (!loaded || f) return;
    setF(loaded);
    setCity(cityOf(loaded.district ?? '') ?? '서울');
  }, [loaded, f]);

  if (!f) return <Loading owner={owner} />;
  const senior = f.ageBand !== undefined;
  const gu = (f.district ?? '').replace(/^(서울|대구)\s*/, '');
  const guKnown = REGIONS[city].includes(gu) && (f.district ?? '').startsWith(city);
  const wants = f.wantedTasks ?? [];
  const ok = !!f.name.trim() && phoneOk(f.phone) && (!senior || (guKnown && wants.length > 0));

  function save() {
    void once(async () => {
      setErr('');
      try {
        await api.updateProfile(uid, { ...f!, name: f!.name.trim(), phone: f!.phone.trim(), experience: f!.experience?.trim() });
        nav(back, { replace: true });
      } catch (e) {
        setErr(toKorean(e));
      }
    });
  }

  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className={`top ${owner ? 'dusk' : 'white'}`}>
        <Back to={back}>{owner ? '서류함' : '내 정보'}</Back>
        <h1 style={{ fontSize: 28 }}>내 정보 고치기</h1>
      </div>
      <form className="body" onSubmit={(e) => { e.preventDefault(); if (ok) save(); }}>
        <div className="card" style={{ gap: 14 }}>
          <label className="field">성함<input value={f.name} maxLength={20} autoComplete="name" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field">휴대폰 번호<input type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="010-0000-0000" /></label>
          {!phoneOk(f.phone) && <p className="err small" style={{ margin: 0 }}>010으로 시작하는 번호를 적어 주세요.</p>}
          <div className="small muted">성함은 근로계약서에 들어가요. 번호는 확정된 뒤 상대방에게만 보여요.</div>
        </div>
        {senior && (
          <>
            <div className="card" style={{ gap: 14 }}>
              <label className="field">나이대
                <select value={f.ageBand} onChange={(e) => setF({ ...f, ageBand: e.target.value })}>
                  {[...(AGES.includes(f.ageBand!) ? [] : [f.ageBand!]), ...AGES].map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <div className="field">사시는 곳
                <div className="seg" role="group" aria-label="사시는 도시" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
                  {Object.keys(REGIONS).map((c) => <button key={c} type="button" aria-pressed={city === c} onClick={() => { setCity(c); if (c !== city) setF({ ...f, district: '' }); }}>{c}</button>)}
                </div>
              </div>
              <label className="field">구·군
                <select value={guKnown ? gu : ''} onChange={(e) => setF({ ...f, district: `${city} ${e.target.value}` })}>
                  <option value="" disabled>골라 주세요</option>
                  {REGIONS[city].map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
            </div>
            <div className="card" style={{ gap: 12 }}>
              <b>관심 있는 일 <span className="small muted" style={{ fontWeight: 400 }}>(최대 {MAX_WANTS}개)</span></b>
              <div className="chips">
                {WANTS.map((t) => (
                  <button key={t} type="button" aria-pressed={wants.includes(t)}
                    onClick={() => setF({ ...f, wantedTasks: wants.includes(t) ? wants.filter((x) => x !== t) : wants.length < MAX_WANTS ? [...wants, t] : wants })}>
                    <TaskIcon task={t} size={26} />{t}
                  </button>
                ))}
              </div>
              {wants.length === 0 && <p className="err small" style={{ margin: 0 }}>하나 이상 골라 주세요.</p>}
              <label className="field">해 보신 일 <span className="small muted" style={{ fontWeight: 400 }}>(한 줄, 사장님께 보여요)</span>
                <input value={f.experience ?? ''} maxLength={100} onChange={(e) => setF({ ...f, experience: e.target.value })} placeholder="예: 식당 주방 10년, 인테리어 현장 3년" />
              </label>
            </div>
          </>
        )}
        {err && <p role="alert" className="err" style={{ margin: 0 }}>{err}</p>}
        <button className={`big${owner ? ' dusk' : ''}`} type="submit" disabled={!ok || busy}>{busy ? '저장하는 중…' : '저장'}</button>
      </form>
    </div>
  );
}
