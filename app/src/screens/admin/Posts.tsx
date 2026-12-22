import { useEffect, useState } from 'react';
import { supabase } from '../../data/supabase';
import { toKorean } from '../../data/errors';
import { won } from '../../domain/fees';
import { BIZ_STATUS_LABEL, type BizStatus } from '../../domain/bizno';
import { dayLabel, timeRange, useOnce } from '../../components/ui';

type Row = { id: string; task: string; date: string; start_time: string; end_time: string; hourly_wage: number; headcount: number; note: string; work_address: string | null; status: string; store_name: string; biz_status: BizStatus; applied: number; confirmed: number };

/** 운영자: 올라온 공고 확인하고 거짓·과장 공고 내리기 (DB 0023 을 적용해야 보여요) */
export default function AdminPosts() {
  const [rows, setRows] = useState<Row[]>();
  const [ready, setReady] = useState(true);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string>();
  const [reason, setReason] = useState('');
  const [busy, once] = useOnce();
  const load = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('admin_jobs');
    if (error?.code === 'PGRST202') setReady(false);
    else if (error) setErr(toKorean(error));
    else setRows(data as Row[]);
  };
  useEffect(() => { void load(); }, []);
  const close = (id: string) => once(async () => {
    const { error } = await supabase!.rpc('admin_close_job', { p_job: id, p_reason: reason });
    if (error) return setErr(toKorean(error));
    setErr('');
    setOpen(undefined);
    setReason('');
    await load();
  });
  if (!ready) return null;
  return (
    <>
      <div className="section-title"><h2>올라온 공고</h2><span>{rows ? `${rows.length}건` : ''}</span></div>
      {err && <p role="alert" className="err">{err}</p>}
      <p className="small muted" style={{ margin: 0 }}>사업자 확인이 안 된 가게의 공고가 위에 있어요. 조건이 거짓이거나 차별·불법이면 내려 주세요. 매주 반복 공고는 다른 날짜까지 모두 내려가요.</p>
      {rows?.map((r) => (
        <div key={r.id} className="card" style={{ gap: 6 }}>
          <div className="row"><b>{r.store_name} · {r.task}</b><span className={`pill ${r.biz_status === 'verified' ? 'green' : r.biz_status === 'rejected' ? 'rose' : 'sun'}`}>{BIZ_STATUS_LABEL[r.biz_status]}</span></div>
          <div className="small">{dayLabel(r.date)} {timeRange(r.start_time.slice(0, 5), r.end_time.slice(0, 5))} · 시급 {won(r.hourly_wage)} · {r.headcount}명 · 신청 {r.applied} · 확정 {r.confirmed}</div>
          {r.work_address && <div className="small muted">현장: {r.work_address}</div>}
          {r.note && <div className="small muted">{r.note}</div>}
          {open === r.id ? (
            <>
              <label className="field">사장님께 보낼 이유<input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="예: 실제 근무 조건과 달라요" /></label>
              {r.confirmed > 0 && <div className="small">확정된 {r.confirmed}명은 기록 없이 취소되고 알림을 받아요.</div>}
              <div className="grid2">
                <button className="ghost" type="button" onClick={() => setOpen(undefined)}>그대로 둘게요</button>
                <button className="ghost" type="button" disabled={busy || !reason.trim()} style={{ borderColor: 'var(--err)', color: 'var(--err)' }} onClick={() => close(r.id)}>공고 내리기</button>
              </div>
            </>
          ) : <button className="ghost" type="button" onClick={() => { setOpen(r.id); setReason(''); }}>문제가 있어요</button>}
        </div>
      ))}
    </>
  );
}
