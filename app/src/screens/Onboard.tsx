import { toKorean } from '../data/errors';
import { useState } from 'react';
import { session } from '../data';
import { useNavigate } from 'react-router-dom';
import { loadSession, peekNext, takeNext } from '../data';
import { supabase } from '../data/supabase';
import { DISCLOSURE } from '../domain/disclosure';

// 주 대상은 시니어지만 나이 제한은 두지 않아요 (만 18세 이상).
const AGES = ['20대 이하 (만 18세 이상)', '30대', '40대', '50대', '60대', '70세 이상'];
const REGIONS: Record<string, string[]> = {
  서울: ['강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구', '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구', '용산구', '은평구', '종로구', '중구', '중랑구'],
  대구: ['중구', '동구', '서구', '남구', '북구', '수성구', '달서구', '달성군', '군위군'],
};
const CATS = ['한식·일반 식당', '분식·패스트푸드', '카페·베이커리', '급식소·구내식당', '반찬가게·도시락', '시장·도소매 가게', '인테리어·시공', '물류·창고', '그 밖의 업종'];

/** 카카오 로그인 후 처음 한 번: 어르신/사장님 정보 */
export default function Onboard() {
  const nav = useNavigate();
  const next = peekNext();
  // 공고 올리다 왔으면 사장님, 지원하다 왔으면 일하는 분으로 미리 골라 둬요
  const [role, setRole] = useState<'senior' | 'owner' | undefined>(next?.startsWith('/o') ? 'owner' : next?.startsWith('/s') ? 'senior' : undefined);
  const [f, setF] = useState({ name: '', phone: '', age: '', city: '서울', gu: '', exp: '', store: '', cat: '', addr: '', biz: '' });
  const [pos, setPos] = useState<{ lat: number; lng: number }>();
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const phoneOk = /^010-?\d{4}-?\d{4}$/.test(f.phone.trim());

  async function save() {
    setErr('');
    try {
      if (session.preview) {
        // 관리자 미리보기: 관리자 계정을 덮어쓰지 않도록 저장하지 않고 다음 화면만 보여줘요
        nav(role === 'senior' ? '/s/jobs' : '/o/post', { replace: true });
        return;
      }
      if (!supabase) return;
      const uid = (await supabase.auth.getUser()).data.user!.id;
      const p = await supabase.from('profiles').upsert({ id: uid, role, name: f.name.trim(), phone: f.phone.trim() });
      if (p.error) throw p.error;
      if (role === 'senior') {
        const s = await supabase.from('seniors').upsert({ id: uid, age_band: f.age, district: `${f.city} ${f.gu}`, experience: f.exp, disclosure_agreed_at: new Date().toISOString() });
        if (s.error) throw s.error;
      } else {
        const s = await supabase.from('stores').insert({ owner_id: uid, name: f.store, category: f.cat, address: f.addr, biz_no: f.biz, lat: pos!.lat, lng: pos!.lng });
        if (s.error) throw s.error;
      }
      await loadSession();
      const back = takeNext();
      nav(back && back.startsWith(role === 'senior' ? '/s' : '/o') ? back : role === 'senior' ? '/s/jobs' : '/o/post', { replace: true });
    } catch (e) {
      setErr(toKorean(e));
    }
  }

  const ready = f.name && phoneOk && (role === 'senior' ? f.age && f.gu && agree : f.store && f.cat && f.addr && f.biz && pos);

  return (
    <div className={`phone${role === 'owner' ? ' owner' : ''}`}>
      <div className={`top ${role === 'owner' ? 'brown' : 'yolk'}`}><h1>처음 오셨네요</h1><div className="sub">1분이면 끝나요. 하려던 일로 바로 돌아가 드릴게요.</div></div>
      <div className="body">
        <div className="grid2">
          <button className="ghost" type="button" aria-pressed={role === 'senior'} onClick={() => setRole('senior')} style={role === 'senior' ? { borderColor: 'var(--leaf)', background: 'var(--leaf-tint)' } : undefined}>일하고 싶어요</button>
          <button className="ghost" type="button" aria-pressed={role === 'owner'} onClick={() => setRole('owner')} style={role === 'owner' ? { borderColor: 'var(--owner)', background: 'var(--owner-tint)' } : undefined}>일손이 필요해요</button>
        </div>
        {role && (
          <>
            <label className="field">성함<input value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <label className="field">휴대폰 번호<input type="tel" value={f.phone} onChange={set('phone')} placeholder="010-0000-0000" /></label>
          </>
        )}
        {role === 'senior' && (
          <>
            <label className="field">나이<select value={f.age} onChange={set('age')} style={{ minHeight: 56, font: 'inherit' }}><option value="">골라 주세요</option>{AGES.map((a) => <option key={a}>{a}</option>)}</select></label>
            <label className="field">사시는 곳<select value={f.city} onChange={(e) => setF({ ...f, city: e.target.value, gu: '' })} style={{ minHeight: 56, font: 'inherit' }}>{Object.keys(REGIONS).map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field">구·군<select value={f.gu} onChange={set('gu')} style={{ minHeight: 56, font: 'inherit' }}><option value="">골라 주세요</option>{REGIONS[f.city].map((a) => <option key={a}>{a}</option>)}</select></label>
            <label className="field">해 보신 일 <span className="small muted" style={{ fontWeight: 400 }}>(한 줄, 선택)</span><input value={f.exp} onChange={set('exp')} placeholder="예: 식당 주방 10년, 인테리어 현장 3년" /></label>
            <div className="card">
              <b>사장님께 보이는 내 기록</b>
              <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
                {DISCLOSURE.map((d) => <li key={d.item}>{d.item}{d.basic ? '' : ' (구독 중인 가게만)'}</li>)}
                <li>전화번호는 사장님이 확정한 뒤에만 보여요</li>
              </ul>
              <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 28, height: 28, accentColor: 'var(--leaf)' }} />
                읽었고 동의합니다
              </label>
            </div>
          </>
        )}
        {role === 'owner' && (
          <>
            <label className="field">가게 이름<input value={f.store} onChange={set('store')} /></label>
            <label className="field">업종<select value={f.cat} onChange={set('cat')} style={{ minHeight: 50, font: 'inherit' }}><option value="">골라 주세요</option>{CATS.map((a) => <option key={a}>{a}</option>)}</select></label>
            <label className="field">가게 주소<input value={f.addr} onChange={set('addr')} placeholder="예: 대구 중구 큰장로26길 …" /></label>
            <label className="field">사업자등록번호<input value={f.biz} onChange={set('biz')} inputMode="numeric" placeholder="000-00-00000" /></label>
            <button className="ghost" type="button" onClick={() => navigator.geolocation.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setErr('위치를 못 찾았어요. 위치 권한을 허용해 주세요.'))}>
              {pos ? '가게 위치 저장됨 ✓' : '지금 가게에 있어요, 위치 저장'}
            </button>
            <div className="small muted">일하시는 분 출근 확인(가게 200m 안)에 쓰여요.</div>
          </>
        )}
        {err && <p className="err">{err}</p>}
        {role && <button className={`big${role === 'owner' ? ' brown' : ''}`} type="button" disabled={!ready} onClick={save}>시작하기</button>}
      </div>
    </div>
  );
}
