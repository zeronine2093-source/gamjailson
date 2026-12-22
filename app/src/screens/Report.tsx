import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, session } from '../data';
import { toKorean } from '../data/errors';
import { Back } from '../components/ui';
import { DETAIL_MAX, EMERGENCY, reasonsFor, validateReport, type ReportKind, type ReportTarget } from '../domain/report';
import type { Role } from '../domain/types';

/** 긴급 전화 (신고·고객센터 맨 위) */
export function Emergency() {
  return (
    <div className="card" style={{ background: '#fff0ee', border: 'none', gap: 8 }}>
      <b>🚨 다치거나 위험하면 앱보다 먼저 전화하세요</b>
      {EMERGENCY.map((e) => (
        <a key={e.tel} href={`tel:${e.tel}`} className="row" style={{ minHeight: 48, padding: '6px 14px', borderRadius: 14, background: '#fff', textDecoration: 'none', color: 'inherit', gap: '0 10px', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 18, flex: '1 0 auto', maxWidth: '100%' }}>📞 {e.label}</b>
          <span className="small muted" style={{ textAlign: 'right' }}>{e.note}</span>
        </a>
      ))}
    </div>
  );
}

const TITLE: Record<ReportTarget, string> = {
  job: '이 공고 신고하기',
  store: '이 가게 신고하기',
  application: '함께 일한 일 신고하기',
  none: '문의하기',
};

/** 신고·문의 보내기: #/report?t=job|store|application|none&id=…&k=report|inquiry&r=senior|owner&why=사유 */
export default function Report() {
  const [q] = useSearchParams();
  const target = (['job', 'store', 'application', 'none'].includes(q.get('t') ?? '') ? q.get('t') : 'none') as ReportTarget;
  const targetId = q.get('id') ?? undefined;
  const kind: ReportKind = q.get('k') === 'inquiry' || target === 'none' ? 'inquiry' : 'report';
  const role: Role = q.get('r') === 'owner' || (q.get('r') !== 'senior' && session.role === 'owner') ? 'owner' : 'senior';
  const owner = role === 'owner';
  const reasons = reasonsFor(kind === 'inquiry' && target === 'application' ? 'none' : target, role);
  const [reason, setReason] = useState(q.get('why') && reasons.includes(q.get('why')!) ? q.get('why')! : kind === 'inquiry' && target === 'application' ? '노쇼 기록 사정 설명' : '');
  const [detail, setDetail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const home = owner ? '/o/today' : '/s/shifts';
  const title = kind === 'inquiry' && target === 'application' ? '사정 알리기' : TITLE[target];

  async function send() {
    const input = { kind, target, targetId, reason, detail };
    const bad = validateReport(input);
    if (bad) return setErr(bad);
    setBusy(true);
    setErr('');
    try {
      await api.submitReport(input);
      setSent(true);
    } catch (e) {
      setErr(toKorean(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className={`top ${owner ? 'dusk' : 'sun'}`}>
        {target === 'none' ? <Back to={`/help?r=${role}`}>고객센터</Back> : <Back to={home} anywhere>뒤로</Back>}
        <h1>{sent ? '잘 받았어요' : title}</h1>
      </div>
      <div className="body">
        {sent ? (
          <>
            <div className="card center" style={{ padding: '28px 18px' }}>
              <div style={{ fontSize: 44 }}>📮</div>
              <b>운영자가 확인하고 알림으로 답해 드릴게요</b>
              <div className="small muted">보내신 분이 누구인지는 운영자만 알아요. 진행 상황은 고객센터에서 볼 수 있어요.</div>
            </div>
            <Link className={`big${owner ? ' dusk' : ''}`} to={`/help?r=${role}`}>고객센터에서 보기</Link>
            <Link className="ghost" to={home}>처음 화면으로</Link>
          </>
        ) : (
          <>
            {kind === 'report' && <Emergency />}
            <div className="card">
              <b>{kind === 'report' ? '어떤 일이 있었나요?' : '무엇이 궁금하세요?'}</b>
              <div className="pills" role="group" aria-label="사유">
                {reasons.map((r) => (
                  <button key={r} type="button" className={`chip${reason === r ? ' on' : ''}`} aria-pressed={reason === r} onClick={() => setReason(r)}
                    style={{ minHeight: 44, padding: '8px 14px', borderRadius: 99, border: `2px solid ${reason === r ? (owner ? 'var(--owner)' : 'var(--main)') : 'var(--line)'}`, background: reason === r ? (owner ? 'var(--owner-tint)' : 'var(--main-tint)') : '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="card">
              <b>자세히 적어 주세요 {reason === '기타' ? '' : '(선택)'}</b>
              <textarea aria-label="자세한 내용" value={detail} onChange={(e) => setDetail(e.target.value.slice(0, DETAIL_MAX))} rows={5}
                placeholder={kind === 'report' ? '언제, 무슨 일이 있었는지 적어 주세요. 전화번호·주민번호 같은 개인정보는 적지 마세요.' : '궁금한 점이나 사정을 적어 주세요.'}
                style={{ width: '100%', fontSize: 17, padding: 12, borderRadius: 14, border: '2px solid var(--line)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
              <div className="small faint" style={{ textAlign: 'right' }}>{detail.length}/{DETAIL_MAX}</div>
            </div>
            {err && <p role="alert" className="err">{err}</p>}
            <button className={`big${owner ? ' dusk' : ''}`} type="button" disabled={busy || !reason} onClick={send} style={{ minHeight: 60, fontSize: 22 }}>
              {busy ? '보내는 중…' : kind === 'report' ? '신고 보내기' : '보내기'}
            </button>
            {!reason && <p className="small muted center" style={{ margin: 0 }}>위에서 {kind === 'report' ? '어떤 일인지' : '무엇이 궁금한지'} 하나를 골라 주세요</p>}
            <p className="small muted" style={{ margin: 0 }}>
              {kind === 'report' ? '신고한 분이 누구인지는 상대에게 보이지 않아요. 거짓 신고가 반복되면 이용이 제한될 수 있어요.' : '운영자가 확인하고 알림으로 답해 드려요.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
