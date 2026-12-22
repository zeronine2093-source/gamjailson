import { Link, useSearchParams } from 'react-router-dom';
import { api, session } from '../data';
import { Back, useData } from '../components/ui';
import { RULES_OWNER, RULES_SENIOR } from '../domain/cancel';
import { REPORT_STATUS_LABEL } from '../domain/report';
import type { Role } from '../domain/types';
import { Emergency } from './Report';
import { CONTACT_PHONE } from '../legal/docs';

/** 고객센터: 긴급 전화, 문의하기, 내 신고·문의와 답변, 취소·노쇼 규칙 */
export default function Help() {
  const [q] = useSearchParams();
  const role: Role = q.get('r') === 'owner' || (q.get('r') !== 'senior' && session.role === 'owner') ? 'owner' : 'senior';
  const owner = role === 'owner';
  const reports = useData(() => api.myReports(), []);
  const pen = useData(() => (owner ? Promise.resolve(undefined) : api.myPenalty(session.seniorId)), [owner]);
  const rules = owner ? RULES_OWNER : RULES_SENIOR;

  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className={`top ${owner ? 'dusk' : 'sun'}`}>
        <Back to={owner ? '/o/docs' : '/s/me'}>{owner ? '서류함' : '내 정보'}</Back>
        <h1>고객센터</h1>
      </div>
      <div className="body">
        <Emergency />

        <Link className={`big${owner ? ' dusk' : ''}`} to={`/report?t=none&k=inquiry&r=${role}`} style={{ minHeight: 60, fontSize: 22 }}>문의하기</Link>
        <div className="small muted" style={{ marginTop: -6 }}>
          가게·공고·함께 일한 분을 신고하려면 그 화면의 '신고하기'를 눌러 주세요. 운영자가 확인하고 알림으로 답해 드려요.
        </div>
        <a className="ghost" href={`tel:${CONTACT_PHONE.replace(/-/g, '')}`} style={{ textAlign: 'center' }}>📞 하루일손 전화 문의 {CONTACT_PHONE}</a>

        {pen && (pen.noShows > 0 || pen.lateCancels > 0 || pen.blockedUntil || pen.suspendedUntil) && (
          <div className="card" style={{ background: 'var(--sun-tint)', border: 'none' }}>
            <b>최근 30일 내 기록</b>
            <div>노쇼 {pen.noShows}번 · 늦은 취소 {pen.lateCancels}번</div>
            {pen.blockedUntil && <div className="err" style={{ margin: 0 }}>{new Date(pen.blockedUntil).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}까지 신청할 수 없어요.</div>}
            {pen.suspendedUntil && <div className="err" style={{ margin: 0 }}>운영자가 {new Date(pen.suspendedUntil).toLocaleDateString('ko-KR')}까지 이용을 멈췄어요.</div>}
            <Link to={`/report?t=none&k=inquiry&r=senior&why=${encodeURIComponent('노쇼 기록 사정 설명')}`} style={{ color: 'var(--main)', fontWeight: 700 }}>사정이 있었다면 알려 주세요</Link>
          </div>
        )}

        <div className="section-title"><h2>내 신고·문의</h2><span>{reports ? `${reports.length}건` : ''}</span></div>
        {reports?.length === 0 && <p className="muted small" style={{ margin: 0 }}>아직 보낸 신고·문의가 없어요.</p>}
        {reports?.map((r) => (
          <div key={r.id} className="card">
            <div className="row">
              <span className={`pill ${r.status === 'done' ? 'lgreen' : 'orange'}`}>{REPORT_STATUS_LABEL[r.status]}</span>
              <span className="small faint">{new Date(r.createdAt).toLocaleDateString('ko-KR')}</span>
            </div>
            <b>{r.kind === 'report' ? '신고' : '문의'} · {r.reason}</b>
            {r.targetLabel && <div className="small muted">{r.targetLabel}</div>}
            {r.detail && <div className="small" style={{ whiteSpace: 'pre-line' }}>{r.detail}</div>}
            {r.reply && (
              <div className="small" style={{ background: 'var(--leaf-tint)', borderRadius: 12, padding: '10px 12px', whiteSpace: 'pre-line' }}>
                <b>운영자 답변</b><br />{r.reply}
              </div>
            )}
          </div>
        ))}

        <div className="section-title"><h2>취소·노쇼 규칙</h2></div>
        <div className="card">
          <ul className="small" style={{ margin: 0, paddingLeft: '1.1em', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rules.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
        <p className="small muted" style={{ margin: 0 }}>신고한 분이 누구인지는 운영자만 알아요. 신고당한 쪽에는 보이지 않아요.</p>
      </div>
    </div>
  );
}
