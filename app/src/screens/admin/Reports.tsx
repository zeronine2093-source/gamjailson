import { useEffect, useState } from 'react';
import { kstTime } from '../../domain/kst';
import { supabase } from '../../data/supabase';
import { toKorean } from '../../data/errors';
import { REPORT_STATUS_LABEL, type ReportStatus } from '../../domain/report';

type Row = {
  id: string; kind: 'report' | 'inquiry'; reporter_id: string | null; reporter_role: string; reporter_name: string | null;
  target_type: string; target_label: string; target_user_id: string | null; target_name: string | null; target_role: string | null;
  target_reports: number; application_id: string | null; reason: string; detail: string; status: ReportStatus; reply: string | null; created_at: string;
};
type Flag = { user_id: string; name: string; role: string; reports: number; strikes: number; suspended_until: string | null };
type Strike = { application_id: string; kind: string; at: string; place: string; excused: boolean };

const ROLE: Record<string, string> = { senior: '일하는 분', owner: '사장님', admin: '운영자' };
const KIND: Record<string, string> = { no_show: '노쇼', very_late: '3시간 안 취소(노쇼)', late: '늦은 취소' };
const day = (iso: string) => kstTime(iso);

/** 운영자 신고함: 신고·문의 처리, 답변, 기록 지우기, 이용 정지 */
export default function AdminReports() {
  const [rows, setRows] = useState<Row[]>();
  const [flags, setFlags] = useState<Flag[]>();
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string>();
  const [reply, setReply] = useState('');
  const [strikes, setStrikes] = useState<{ user: string; list: Strike[] }>();
  const [showDone, setShowDone] = useState(false);
  const [asking, setAsking] = useState<string>();

  const call = async (fn: string, args: Record<string, unknown> = {}) => {
    const { data, error } = await supabase!.rpc(fn, args);
    if (error) { setErr(toKorean(error)); throw error; }
    setErr('');
    return data;
  };
  const load = () => {
    if (!supabase) return;
    call('admin_reports').then((d) => setRows(d as Row[])).catch(() => {});
    call('admin_flags').then((d) => setFlags(d as Flag[])).catch(() => {});
  };
  useEffect(load, []);

  async function save(id: string, status: ReportStatus) {
    try {
      await call('admin_set_report', { p_id: id, p_status: status, p_reply: reply || null });
    } catch {
      return; // 쓰던 답변은 그대로 두고, 오류는 위에 보여요
    }
    setOpen(undefined);
    setReply('');
    load();
  }
  async function showStrikes(user: string) {
    // 못 읽었을 때 '기록이 없어요'로 보이면 안 돼요. 오류는 위에 보여요
    const list = (await call('admin_user_strikes', { p_user: user }).catch(() => undefined)) as Strike[] | undefined;
    setStrikes(list && { user, list });
  }
  async function excuse(app: string, user: string) {
    await call('admin_excuse', { p_app: app }).catch(() => {});
    showStrikes(user);
    load();
  }
  async function suspend(user: string, days: number) {
    await call('admin_suspend', { p_user: user, p_days: days, p_reason: days > 0 ? '신고·노쇼 누적' : '' }).catch(() => {});
    setAsking(undefined);
    load();
  }

  const waiting = rows?.filter((r) => r.status !== 'done') ?? [];
  const list = showDone ? rows ?? [] : waiting;

  const strikeBox = (user: string) => strikes?.user === user && (
    <div style={{ background: 'var(--bg, #faf6ee)', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {strikes.list.length === 0 && <span className="small muted">최근 60일 노쇼·늦은 취소 기록이 없어요.</span>}
      {strikes.list.map((s) => (
        <div key={s.application_id} className="row small">
          <span>{day(s.at)} · {KIND[s.kind] ?? s.kind}<br /><span className="muted">{s.place}</span></span>
          {s.excused ? <span className="pill gray">지움</span> : <button className="link" type="button" onClick={() => excuse(s.application_id, user)}>기록 지우기</button>}
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div className="section-title"><h2>신고함</h2><span>{rows ? `처리 대기 ${waiting.length}건` : ''}</span></div>
      {err && <p role="alert" className="err">{err}</p>}

      {!!flags?.length && (
        <div className="card" style={{ border: '2px solid var(--err)' }}>
          <b>살펴볼 계정</b>
          <div className="small muted">최근 90일 신고 3건 이상, 30일 노쇼 경고 3번 이상, 또는 정지 중인 계정이에요.</div>
          {flags.map((f) => (
            <div key={f.user_id} style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="row">
                <b>{f.name} <span className="small muted">({ROLE[f.role] ?? f.role})</span></b>
                <span className="small">{f.reports > 0 && `신고 ${f.reports}건 `}{f.strikes > 0 && `경고 ${f.strikes}번`}</span>
              </div>
              {f.suspended_until && <span className="pill rose" style={{ alignSelf: 'flex-start' }}>{day(f.suspended_until)}까지 정지</span>}
              {asking === f.user_id && !f.suspended_until ? (
                <>
                  <div className="small">{f.name} 님은 7일 동안 {f.role === 'owner' ? '공고를 올릴 수 없고, 지금 올라온 공고도 모두 내려가요. 정지를 풀어도 내려간 공고는 돌아오지 않아요.' : '일을 신청할 수 없어요.'} 본인에게 알림이 가요.</div>
                  <div className="grid2">
                    <button className="ghost" type="button" onClick={() => setAsking(undefined)}>그대로 둘게요</button>
                    <button className="ghost" type="button" style={{ borderColor: 'var(--err)', color: 'var(--err)' }} onClick={() => suspend(f.user_id, 7)}>7일 정지하기</button>
                  </div>
                </>
              ) : (
              <div className="grid2">
                {f.suspended_until
                  ? <button className="ghost" type="button" onClick={() => suspend(f.user_id, 0)}>정지 풀기</button>
                  : <button className="ghost" type="button" onClick={() => setAsking(f.user_id)}>7일 정지</button>}
                {f.role === 'senior' && <button className="ghost" type="button" onClick={() => showStrikes(f.user_id)}>노쇼 기록 보기</button>}
              </div>
              )}
              {strikeBox(f.user_id)}
            </div>
          ))}
        </div>
      )}

      {rows?.length === 0 && <p className="small muted" style={{ margin: 0 }}>아직 들어온 신고·문의가 없어요. 들어오면 알림으로도 알려 드려요.</p>}
      {list.map((r) => (
        <div key={r.id} className="card" style={{ gap: 6 }}>
          <div className="row">
            <span className={`pill ${r.kind === 'report' ? 'rose' : 'sun'}`}>{r.kind === 'report' ? '신고' : '문의'} · {REPORT_STATUS_LABEL[r.status]}</span>
            <span className="small faint">{day(r.created_at)}</span>
          </div>
          <b>{r.reason}</b>
          <div className="small">보낸 분: {r.reporter_name ?? '탈퇴한 회원'} ({ROLE[r.reporter_role] ?? r.reporter_role})</div>
          {r.target_user_id && (
            <div className="small">대상: {r.target_name ?? '탈퇴한 회원'} ({ROLE[r.target_role ?? ''] ?? '-'}){r.kind === 'report' && ` · 최근 90일 신고 ${r.target_reports}건`}</div>
          )}
          {r.target_label && <div className="small muted">{r.target_label}</div>}
          {r.detail && <div className="small" style={{ whiteSpace: 'pre-line', background: 'var(--sun-tint)', borderRadius: 10, padding: '8px 10px' }}>{r.detail}</div>}
          {r.reply && <div className="small" style={{ whiteSpace: 'pre-line' }}><b>보낸 답변:</b> {r.reply}</div>}
          {open === r.id ? (
            <>
              <textarea aria-label="답변" value={reply} onChange={(e) => setReply(e.target.value.slice(0, 1000))} rows={3} placeholder="보낸 분께 알림으로 갈 답변 (비워도 돼요)"
                style={{ width: '100%', fontSize: 16, padding: 10, borderRadius: 12, border: '2px solid var(--line)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
              <div className="grid2">
                <button className="ghost" type="button" onClick={() => save(r.id, 'reviewing')}>확인 중으로</button>
                <button className="ghost" type="button" style={{ borderColor: 'var(--main)', color: 'var(--main)' }} onClick={() => save(r.id, 'done')}>처리 완료</button>
              </div>
            </>
          ) : (
            <div className="grid2">
              <button className="ghost" type="button" onClick={() => { setOpen(r.id); setReply(''); }}>답변·처리</button>
              {r.kind === 'report' && r.reporter_role === 'senior' && r.reporter_id && <button className="ghost" type="button" onClick={() => showStrikes(r.reporter_id!)}>보낸 분 노쇼 기록</button>}
              {r.target_role === 'senior' && r.target_user_id && <button className="ghost" type="button" onClick={() => showStrikes(r.target_user_id!)}>대상 노쇼 기록</button>}
            </div>
          )}
          {r.reporter_id && strikeBox(r.reporter_id)}
          {r.target_user_id && r.target_user_id !== r.reporter_id && strikeBox(r.target_user_id)}
        </div>
      ))}
      {!!rows?.length && rows.length !== waiting.length && (
        <button className="link" type="button" onClick={() => setShowDone(!showDone)}>{showDone ? '처리 끝난 건 숨기기' : `처리 끝난 ${rows.length - waiting.length}건도 보기`}</button>
      )}
    </>
  );
}
