import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/ui';
import { useTossBack } from '../components/useTossBack';
import { EFFECTIVE, IS_DRAFT, LEGAL, LEGAL_ORDER, type LegalDoc, type LegalKey } from '../legal/docs';

/** 약관 본문. 링크로 보는 화면과 가입 중 펼쳐 보는 창이 같이 써요. */
export function LegalBody({ doc }: { doc: LegalDoc }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, lineHeight: 1.6 }}>
      <div className="pill" style={{ background: 'var(--sun-tint)', fontSize: 14 }}>{IS_DRAFT && '시범 운영용 초안 · '}시행 {EFFECTIVE}</div>
      {doc.sections.map((s) => (
        <section key={s.h} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 style={{ fontSize: 18, margin: 0 }}>{s.h}</h2>
          {s.table && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
                <thead>
                  <tr>{s.table[0].map((c) => <th key={c} style={{ textAlign: 'left', borderBottom: '2px solid var(--line)', padding: '6px 4px' }}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {s.table.slice(1).map((r) => (
                    <tr key={r[0]}>{r.map((c, i) => <td key={i} style={{ borderBottom: '1px solid var(--line)', padding: '6px 4px', verticalAlign: 'top', fontWeight: i === 0 ? 700 : 400 }}>{c}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {s.p?.map((t) => <p key={t} style={{ margin: 0, fontSize: 16 }}>{linkify(t)}</p>)}
          {s.list && <ul style={{ margin: 0, paddingLeft: '1.2em', fontSize: 16 }}>{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

function linkify(t: string) {
  const m = t.match(/https:\/\/\S+/);
  if (!m) return t;
  const [before, after] = t.split(m[0]);
  return <>{before}<a href={m[0]} target="_blank" rel="noopener">요청서 열기</a>{after}</>;
}

/** 가입·동의 화면에서 쓰던 내용을 잃지 않게, 화면을 옮기지 않고 위에 펼쳐 보여요 */
export function LegalSheet({ k, onClose }: { k: LegalKey; onClose: () => void }) {
  const doc = LEGAL[k];
  const close = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useTossBack(true, onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={doc.title} style={{ position: 'fixed', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, background: 'rgba(40,28,10,.45)', display: 'flex', justifyContent: 'center' }}>
      <div className="phone" style={{ background: 'var(--paper)', width: '100%', overflowY: 'auto' }}>
        <div className="row" style={{ position: 'sticky', top: 0, background: 'var(--paper)', padding: '12px 16px', borderBottom: '1px solid var(--line)', zIndex: 2 }}>
          <b style={{ fontSize: 19 }}>{doc.title}</b>
          <button ref={close} type="button" className="ghost" style={{ minHeight: 44 }} onClick={onClose}>닫기</button>
        </div>
        <div className="body"><LegalBody doc={doc} /></div>
      </div>
    </div>
  );
}

/** #/legal/terms · #/legal/privacy · #/legal/location — 로그인 없이 누구나 볼 수 있어요 (스토어 등록용 주소) */
export default function Legal() {
  const { doc } = useParams();
  const nav = useNavigate();
  const k = (LEGAL_ORDER as string[]).includes(doc ?? '') ? (doc as LegalKey) : 'terms';
  const d = LEGAL[k];
  return (
    <div className="phone" style={{ background: 'var(--paper)' }}>
      <div style={{ position: 'sticky', top: 0, background: 'var(--paper)', zIndex: 5, borderBottom: '1px solid var(--line)' }}>
        <div className="row" style={{ padding: '8px 12px' }}>
          <button type="button" className="back" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}>
            <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="chev" size={22} /></span>뒤로
          </button>
        </div>
        <div className="scroll-x" style={{ margin: 0, padding: '0 12px 10px' }}>
          {LEGAL_ORDER.map((x) => (
            <Link key={x} to={`/legal/${x}`} replace className="pill" style={{ textDecoration: 'none', fontSize: 15, background: x === k ? 'var(--dusk-ink)' : 'var(--bg)', color: x === k ? '#fff' : 'inherit' }}>{LEGAL[x].short}</Link>
          ))}
        </div>
      </div>
      <div className="body">
        <h1 style={{ fontSize: 24 }}>{d.title}</h1>
        <LegalBody doc={d} />
      </div>
    </div>
  );
}

/** 가입할 때 받는 동의 (모두 필수) */
export const CONSENTS: { id: string; label: string; doc?: LegalKey }[] = [
  { id: 'age', label: '만 18세 이상이에요' },
  { id: 'terms', label: '이용약관에 동의해요', doc: 'terms' },
  { id: 'privacy', label: '개인정보 수집·이용에 동의해요', doc: 'privacy' },
  { id: 'location', label: '위치기반서비스 이용약관에 동의해요', doc: 'location' },
];

export function ConsentList({ checked, onChange, accent = 'var(--main)' }: { checked: string[]; onChange: (v: string[]) => void; accent?: string }) {
  // 약관 창도 기록에 남겨서, 휴대폰 뒤로 가기를 누르면 가입 단계가 아니라 약관 창만 닫혀요
  const nav = useNavigate();
  const loc = useLocation();
  const open = (loc.state as { sheet?: LegalKey } | null)?.sheet;
  const show = (k: LegalKey) => nav(loc.pathname + loc.search, { state: { ...(loc.state as object | null), sheet: k } });
  const all = CONSENTS.every((c) => checked.includes(c.id));
  const box = { width: 26, height: 26, accentColor: accent, flex: 'none' } as const;
  return (
    <div className="card" style={{ gap: 4, padding: '10px 16px' }}>
      <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 800, fontSize: 18, minHeight: 52, cursor: 'pointer', borderBottom: '1px solid var(--line)' }}>
        <input type="checkbox" checked={all} onChange={(e) => onChange(e.target.checked ? CONSENTS.map((c) => c.id) : [])} style={box} />
        모두 동의해요
      </label>
      {CONSENTS.map((c) => (
        <div key={c.id} className="row" style={{ minHeight: 48 }}>
          <label style={{ display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer', flex: 1 }}>
            <input type="checkbox" checked={checked.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...checked, c.id] : checked.filter((x) => x !== c.id))} style={box} />
            <span><span style={{ color: accent, fontWeight: 700 }}>[필수]</span> {c.label}</span>
          </label>
          {c.doc && <button type="button" className="link" aria-label={`${c.label.replace('에 동의해요', '')} 보기`} style={{ minHeight: 44, minWidth: 44, padding: '0 6px' }} onClick={() => show(c.doc!)}>보기</button>}
        </div>
      ))}
      {open && <LegalSheet k={open} onClose={() => nav(-1)} />}
    </div>
  );
}

export const allConsented = (checked: string[]) => CONSENTS.every((c) => checked.includes(c.id));
