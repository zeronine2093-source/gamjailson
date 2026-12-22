import type React from 'react';
import { AGES, CATS, MAX_WANTS, REGIONS, WANTS, phoneOk as isPhone } from '../domain/options';
import { toKorean } from '../data/errors';
import { formatBizNo, normalizeBizNo, validBizNo } from '../domain/bizno';
import { useEffect, useState } from 'react';
import { MARKETS } from '../domain/markets';
import { session } from '../data';
import { useNavigate } from 'react-router-dom';
import { loadSession, peekNext, takeNext } from '../data';
import { supabase } from '../data/supabase';
import { locate } from '../data/position';
import { isToss } from '../platform';
import { useTossBack } from '../components/useTossBack';
import { DISCLOSURE } from '../domain/disclosure';
import { Icon, TaskIcon, useOnce } from '../components/ui';
import { ConsentList, allConsented } from './Legal';
import { TERMS_VERSION } from '../legal/docs';

/** 카카오 로그인 후 처음 한 번: 어르신/사장님 정보 */
export default function Onboard() {
  const nav = useNavigate();
  const next = peekNext();
  // 공고 올리다 왔으면 사장님, 지원하다 왔으면 일하는 분으로 미리 골라 둬요
  const [role, setRole] = useState<'senior' | 'owner' | undefined>(next?.startsWith('/o') ? 'owner' : next?.startsWith('/s') ? 'senior' : undefined);
  const [f, setF] = useState({ name: '', phone: '', age: '', city: '서울', gu: '', exp: '', store: '', cat: '', addr: '', biz: '', five: '', market: '' });
  const [pos, setPos] = useState<{ lat: number; lng: number }>();
  /** 지금 가게가 아니라서 위치는 나중에 저장 (그전에는 QR 로만 출근) */
  const [later, setLater] = useState(false);
  const [agree, setAgree] = useState(false);
  const [consents, setConsents] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, once] = useOnce();
  const [step, setStep] = useState(role ? 1 : 0);
  const [tasks, setTasks] = useState<string[]>([]);
  // 토스: 토스에서 동의한 이름·전화번호를 미리 채우고, 위쪽 뒤로 가기는 앞 단계로
  useEffect(() => {
    if (!__TOSS__) return;
    import('../data/toss').then((m) => {
      const p = m.tossPrefill();
      setF((x) => ({ ...x, name: x.name || p.name, phone: x.phone || p.phone }));
    });
  }, []);
  useTossBack(step > 0, () => setStep((n) => Math.max(0, n - 1)));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const phoneOk = isPhone(f.phone);

  async function save() {
    setErr('');
    try {
      if (session.preview) {
        // 관리자 미리보기: 관리자 계정을 덮어쓰지 않도록 저장하지 않고 다음 화면만 보여줘요
        nav(`/verify?next=${encodeURIComponent(role === 'senior' ? '/s/jobs' : '/o/post')}`, { replace: true });
        return;
      }
      if (!supabase) return;
      const uid = (await supabase.auth.getUser()).data.user!.id;
      const p = await supabase.from('profiles').upsert({ id: uid, role, name: f.name.trim(), phone: f.phone.trim(), terms_version: TERMS_VERSION, location_agreed_at: new Date().toISOString() });
      if (p.error) throw p.error;
      if (role === 'senior') {
        const s = await supabase.from('seniors').upsert({ id: uid, age_band: f.age, district: `${f.city} ${f.gu}`, experience: f.exp, wanted_tasks: tasks, disclosure_agreed_at: new Date().toISOString() });
        if (s.error) throw s.error;
      } else {
        // 앞에서 가게까지 저장되고 끊겼다가 다시 누른 경우, 가게를 두 개 만들지 않아요
        const had = await supabase.from('stores').select('id').eq('owner_id', uid).limit(1).maybeSingle();
        if (had.error) throw had.error;
        const info = { name: f.store, category: f.cat, address: f.addr, biz_no: formatBizNo(f.biz), five_plus: f.five === '5+', market_id: f.market || null, lat: pos?.lat ?? null, lng: pos?.lng ?? null };
        const s = had.data ? await supabase.from('stores').update(info).eq('id', had.data.id) : await supabase.from('stores').insert({ owner_id: uid, ...info });
        if (s.error) throw s.error;
      }
      await loadSession();
      const back = takeNext();
      const dest = back && back.startsWith(role === 'senior' ? '/s' : '/o') ? back : role === 'senior' ? '/s/jobs' : '/o/post';
      nav(isToss ? dest : `/verify?next=${encodeURIComponent(dest)}`, { replace: true }); // 포트원 본인인증은 토스 안에서 쓰지 않아요
    } catch (e) {
      // 서버가 아직 위치 없는 가게를 받지 못하면 (DB 0023 적용 전) 무엇이 필요한지 알려 줘요
      if (role === 'owner' && !pos && (e as { code?: string }).code === '23502') { setLater(false); setStep(3); setErr('지금은 가게 위치가 있어야 가입할 수 있어요. 가게에 계실 때 위치 저장을 눌러 주세요.'); return; }
      setErr(toKorean(e));
    }
  }

  const steps = 4; // 역할 고르기 다음 단계 수
  const okStep = [
    !!role,
    !!f.name.trim() && phoneOk,
    role === 'owner' ? !!(f.store && f.cat) : !!(f.age && f.gu),
    role === 'owner' ? !!(f.addr && validBizNo(f.biz) && f.five && (pos || later)) : tasks.length > 0,
    (role === 'owner' || agree) && allConsented(consents),
  ][step];
  const last = step === steps;
  const accent = role === 'owner' ? 'var(--owner)' : 'var(--main)';
  const tint = role === 'owner' ? 'var(--owner-tint)' : 'var(--main-tint)';
  const pick = (t: string) => setTasks(tasks.includes(t) ? tasks.filter((x) => x !== t) : tasks.length < MAX_WANTS ? [...tasks, t] : tasks);
  const tile = (on: boolean): React.CSSProperties => ({ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 104, borderRadius: 22, border: `2px solid ${on ? accent : 'var(--line)'}`, background: on ? tint : 'var(--paper)', fontWeight: 700, fontSize: 16, cursor: 'pointer', boxShadow: on ? 'none' : 'var(--sh-1)' });
  const Title = ({ t, sub }: { t: React.ReactNode; sub?: string }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '6px 2px 6px' }}>
      <h1 style={{ fontSize: 24 }}>{t}</h1>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );

  return (
    <div className={`phone${role === 'owner' ? ' owner' : ''}`} style={{ background: 'var(--paper)' }}>
      <div style={{ position: 'sticky', top: 0, background: 'var(--paper)', zIndex: 5 }}>
        <div className="row" style={{ padding: '10px 12px 6px' }}>
          <button type="button" className="back" onClick={() => setStep(Math.max(0, step - 1))} style={{ visibility: step > 0 ? 'visible' : 'hidden', background: 'none', border: 'none', cursor: 'pointer' }} aria-label="이전">
            <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="chev" size={24} /></span>
          </button>
          <b>회원가입</b>
          <span className="small muted" style={{ minWidth: 44, textAlign: 'right' }}>{step > 0 ? `${step}/${steps}` : ''}</span>
        </div>
        <div style={{ height: 4, background: 'var(--line)' }}>
          <div style={{ height: 4, width: `${(step / steps) * 100}%`, background: accent, transition: 'width .25s' }} />
        </div>
      </div>

      <div className="body" style={{ gap: 16, paddingTop: 22 }}>
        {step === 0 && (
          <>
            <Title t={<>반가워요!<br />어떻게 쓰실 건가요?</>} sub="고른 뒤에도 하려던 일로 바로 돌아가 드릴게요." />
            {([['senior', '일하고 싶어요', '집 근처 짧은 일을 찾아요', 'kitchen'], ['owner', '일손이 필요해요', '가게에서 쓸 단기 일손을 구해요', 'shop']] as const).map(([r, t, d, k]) => (
              <button key={r} type="button" className="card" onClick={() => { setRole(r); setStep(1); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, cursor: 'pointer', textAlign: 'left', font: 'inherit', padding: '18px 16px', border: role === r ? `2px solid ${r === 'owner' ? 'var(--owner)' : 'var(--main)'}` : undefined }}>
                <TaskIcon kind={k} size={60} />
                <div style={{ flex: 1 }}><b style={{ fontSize: 19 }}>{t}</b><div className="small muted">{d}</div></div>
                <Icon name="chev" size={22} />
              </button>
            ))}
          </>
        )}

        {step === 1 && (
          <>
            <Title t={<>성함과 연락처를<br />알려 주세요</>} sub="연락처는 사장님이 확정한 뒤에만 서로 보여요." />
            <label className="field">성함<input value={f.name} maxLength={20} onChange={set('name')} autoComplete="name" placeholder="홍길동" /></label>
            <label className="field">휴대폰 번호<input type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="010-0000-0000" /></label>
            {!phoneOk && f.phone.length > 3 && <p className="err small" style={{ margin: 0 }}>010으로 시작하는 번호를 적어 주세요.</p>}
          </>
        )}

        {step === 2 && role === 'senior' && (
          <>
            <Title t={<>나이와 사시는 곳을<br />알려 주세요</>} sub="집 가까운 일부터 보여 드려요. 정확한 주소는 묻지 않아요." />
            <div className="field">나이
              <div className="grid3">
                {AGES.map((a) => <button key={a} type="button" aria-pressed={f.age === a} onClick={() => setF({ ...f, age: a })} style={{ ...tile(f.age === a), minHeight: 52, fontSize: 15 }}>{a.replace(' (만 18세 이상)', '')}</button>)}
              </div>
              <span className="small muted" style={{ fontWeight: 400 }}>만 18세 이상이면 누구나 가입할 수 있어요.</span>
            </div>
            <div className="field">사시는 곳
              <div className="seg" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))', background: 'rgba(29,24,19,.05)' }}>
                {Object.keys(REGIONS).map((c) => <button key={c} type="button" aria-pressed={f.city === c} onClick={() => setF({ ...f, city: c, gu: '' })}>{c}</button>)}
              </div>
            </div>
            <label className="field">구·군<select value={f.gu} onChange={set('gu')}><option value="">골라 주세요</option>{REGIONS[f.city].map((a) => <option key={a}>{a}</option>)}</select></label>
          </>
        )}

        {step === 3 && role === 'senior' && (
          <>
            <Title t={<>어떤 일에<br />관심이 있으세요?</>} sub="고른 일은 목록에 '관심 업무'라고 표시해 드려요. (최대 3개)" />
            <div className="grid2">
              {WANTS.map((t) => (
                <button key={t} type="button" onClick={() => pick(t)} style={tile(tasks.includes(t))} aria-pressed={tasks.includes(t)}>
                  <TaskIcon task={t} size={44} />{t}
                </button>
              ))}
            </div>
            <label className="field">해 보신 일 <span className="small muted" style={{ fontWeight: 400 }}>(한 줄, 선택)</span><input value={f.exp} maxLength={100} onChange={set('exp')} placeholder="예: 식당 주방 10년, 인테리어 현장 3년" /></label>
          </>
        )}

        {step === 4 && role === 'senior' && (
          <>
            <Title t={<>마지막으로,<br />기록 공개와 약관을 확인해 주세요</>} sub="일한 기록이 쌓이면 다음 일을 구하기 쉬워져요." />
            <div className="card" style={{ background: 'var(--bg)', boxShadow: 'none' }}>
              <b>사장님께 보이는 내 기록</b>
              <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
                {DISCLOSURE.map((d) => <li key={d.item}>{d.item}{d.basic ? '' : ' (구독 중인 가게만)'}</li>)}
                <li>전화번호는 사장님이 확정한 뒤에만 보여요</li>
              </ul>
              <div className="small muted">서로 남긴 평가는 누가 남겼는지 모르게 모아서만 보여요.</div>
            </div>
            <label className="card" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', fontWeight: 700, cursor: 'pointer', border: agree ? '2px solid var(--main)' : undefined }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 26, height: 26, accentColor: 'var(--main)' }} />
              기록 공개를 읽었고 동의합니다
            </label>
            <ConsentList checked={consents} onChange={setConsents} />
          </>
        )}

        {step === 4 && role === 'owner' && (
          <>
            <Title t={<>마지막으로,<br />약관을 확인해 주세요</>} sub="일하시는 분과 맺는 근로계약은 사장님과 그분이 직접 맺어요. 하루일손은 이어 주고 기록을 도와요." />
            <ConsentList checked={consents} onChange={setConsents} accent="var(--owner)" />
          </>
        )}

        {step === 2 && role === 'owner' && (
          <>
            <Title t={<>가게를<br />알려 주세요</>} sub="일하실 분들이 공고에서 보는 이름이에요." />
            <label className="field">가게 이름<input value={f.store} maxLength={40} onChange={set('store')} placeholder="예: 서문 국수집" /></label>
            <div className="field">업종
              <div className="grid3">
                {CATS.map(([c, t]) => (
                  <button key={c} type="button" aria-pressed={f.cat === c} onClick={() => setF({ ...f, cat: c })} style={{ ...tile(f.cat === c), minHeight: 92, fontSize: 15.5 }}>
                    <TaskIcon task={t} size={36} />{c}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 3 && role === 'owner' && (
          <>
            <Title t={<>가게 주소와<br />사업자 정보를 알려 주세요</>} sub="근로계약서와 출근 확인에 쓰여요. 손님에게 사업자번호는 보이지 않아요." />
            <label className="field">가게 주소<input value={f.addr} maxLength={120} onChange={set('addr')} placeholder="예: 대구 중구 큰장로26길 …" /></label>
            <label className="field">시장·상가 안에 있나요? <span className="small muted" style={{ fontWeight: 400 }}>(선택, 같은 시장 일손을 함께 써요)</span>
              <select value={f.market} onChange={set('market')}>
                <option value="">아니요 / 목록에 없어요</option>
                {(['대구', '서울'] as const).map((c) => <optgroup key={c} label={c}>{MARKETS.filter((m) => m.city === c).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="field">사업자등록번호<input value={f.biz} onChange={set('biz')} inputMode="numeric" placeholder="000-00-00000" /></label>
            {normalizeBizNo(f.biz).length === 10 && !validBizNo(f.biz) && <p className="err" style={{ margin: 0 }}>사업자등록번호가 맞지 않아요. 다시 확인해 주세요.</p>}
            {validBizNo(f.biz) && <div className="small" style={{ color: 'var(--owner)', fontWeight: 700 }}>번호 형식 확인됨 · 가입 뒤 하루일손이 사업자 상태를 한 번 더 확인해요</div>}
            <div className="field">일하는 직원 수 <span className="small muted" style={{ fontWeight: 400 }}>(사장님 빼고, 아르바이트 포함 평소 인원)</span>
              <div className="grid2">
                {([['4', '4명 이하'], ['5+', '5명 이상']] as const).map(([v, t]) => (
                  <button key={v} type="button" aria-pressed={f.five === v} onClick={() => setF({ ...f, five: v })} style={{ ...tile(f.five === v), minHeight: 64 }}>{t}</button>
                ))}
              </div>
              <span className="small muted" style={{ fontWeight: 400 }}>5명 이상이면 법에 따라 밤(22시~6시)·8시간 넘는 근무에 50%를 더 드려야 해요. 앱이 급여와 계약서에 자동으로 넣어요.</span>
            </div>
            <button className="ghost" type="button" style={pos ? { borderColor: 'var(--owner)', background: 'var(--owner-tint)' } : undefined} onClick={() => locate().then((p) => { setPos(p); setLater(false); setErr(''); }, () => setErr('위치를 못 찾았어요. 위치 권한을 허용해 주세요.'))}>
              <Icon name="pin" />{pos ? '가게 위치 저장됨' : '지금 가게에 있어요, 위치 저장'}
            </button>
            <div className="small muted">일하시는 분 출근 확인(가게 200m 안)과 가까운 순 정렬에 쓰여요.</div>
            {!pos && (
              <label className={`check-row${later ? ' on owner-on' : ''}`} style={{ padding: 12, fontSize: 16 }}>
                <input type="checkbox" checked={later} onChange={() => setLater(!later)} />
                <span><b>지금 가게가 아니에요</b><span className="small muted" style={{ display: 'block', fontWeight: 400 }}>나중에 가게에서 저장할게요. 그전에는 출근 QR로만 출근할 수 있어요.</span></span>
              </label>
            )}
          </>
        )}
        {err && <p role="alert" className="err">{err}</p>}
      </div>
      {step > 0 && (
        <div className="foot">
          <button className={`big${role === 'owner' ? ' dusk' : ''}`} type="button" disabled={!okStep || busy} onClick={() => (last ? once(save) : setStep(step + 1))}>
            {busy ? '저장하는 중…' : last ? '가입 완료' : '다음'}
          </button>
        </div>
      )}
    </div>
  );
}
