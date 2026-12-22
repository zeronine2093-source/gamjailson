import { Brand } from '../../components/Brand';
import { PushCard } from '../../components/Notify';
import AdminReports from './Reports';
import AdminPosts from './Posts';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startPreview } from '../../data';
import { supabase, signOut } from '../../data/supabase';
import { toKorean } from '../../data/errors';
import { BIZ_STATUS_LABEL, type BizStatus } from '../../domain/bizno';

type Overview = { seniors: number; owners: number; stores: number; open_jobs: number; applications: number; completed: number };
type AdminStore = { id: string; name: string; category: string; address: string; biz_no: string; biz_status: BizStatus };
type UnconfirmSignal = { store_id: string; store_name: string; cnt: number; last_at: string };
type Signal = { store_id: string; senior_id: string; shifts: number; last_date: string; quiet_days: number; store_still_posting: boolean };

const ICON = {
  worker: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  store: <><path d="M4 9l1.5-5h13L20 9" /><path d="M4 9h16v2a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z" /><path d="M5 13v7h14v-7" /></>,
};

export default function Admin() {
  const nav = useNavigate();
  const [ov, setOv] = useState<Overview>();
  const [signals, setSignals] = useState<Signal[]>();
  const [unconfirms, setUnconfirms] = useState<UnconfirmSignal[]>();
  const [err, setErr] = useState('');
  const [bizErr, setBizErr] = useState('');
  const [stores, setStores] = useState<AdminStore[]>();
  const loadStores = () => supabase?.rpc('admin_stores').then(({ data, error }) => (error ? setErr(toKorean(error)) : setStores(data as AdminStore[])));
  async function setBiz(id: string, status: BizStatus) {
    const { error } = await supabase!.rpc('admin_set_biz_status', { p_store: id, p_status: status });
    setBizErr(error ? `저장하지 못했어요. ${toKorean(error)}` : '');
    loadStores();
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('admin_overview').then(({ data, error }) => (error ? setErr(toKorean(error)) : setOv((data as Overview[])[0])));
    loadStores();
    supabase.rpc('admin_dropoff_signals').then(({ data, error }) => (error ? setErr(toKorean(error)) : setSignals(data as Signal[])));
    supabase.rpc('admin_unconfirm_signals').then(({ data, error }) => (error ? setErr(toKorean(error)) : setUnconfirms(data as UnconfirmSignal[])));
  }, []);

  const preview = (to: string) => {
    startPreview();
    nav(to);
  };

  const stats: [string, number | undefined][] = [
    ['일하는 분', ov?.seniors],
    ['사장님', ov?.owners],
    ['가게', ov?.stores],
    ['모집 중 공고', ov?.open_jobs],
    ['지원', ov?.applications],
    ['완료된 근무', ov?.completed],
  ];

  return (
    <div className="phone">
      <div className="top sun">
        <div className="row">
          <Brand />
          <span className="pill" style={{ background: 'var(--ink)', color: '#fff' }}>관리자</span>
        </div>
        <h1>운영 현황</h1>
        <div className="sub">가입·공고·근무 숫자를 한눈에 봐요.</div>
      </div>
      <div className="body">
        {err && <p role="alert" className="err">{err}</p>}
        <div className="section-title"><h2>홈 화면 보기</h2><span>예시 데이터</span></div>
        <div className="grid2">
          {([['/s/jobs', '일하는 분 홈 보기', 'worker', 'var(--main-tint)', 'var(--main)'], ['/o/today', '사장님 홈 보기', 'store', 'var(--owner-tint)', 'var(--owner)']] as const).map(([to, label, icon, bg, fg]) => (
            <button key={to} type="button" className="card" style={{ cursor: 'pointer', alignItems: 'flex-start', textAlign: 'left', font: 'inherit' }} onClick={() => preview(to)}>
              <span className="icon-tile" style={{ background: bg, color: fg, width: 44, height: 44, borderRadius: 12 }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">{ICON[icon]}</svg>
              </span>
              <b>{label}</b>
              <span className="small muted">실제 회원 정보는 건드리지 않아요</span>
            </button>
          ))}
        </div>

        <div className="grid2">
          <button type="button" className="ghost" onClick={() => preview('/onboard')}>가입 화면 점검</button>
          <button type="button" className="ghost" onClick={() => preview('/')}>첫 화면(로그인) 점검</button>
        </div>
        <p className="small muted" style={{ margin: '-4px 2px 0' }}>점검 중 입력한 내용은 저장되지 않아요. 예시 화면에서는 진짜 알림이 생기지 않아요.</p>

        <AdminReports />
        <AdminPosts />

        <div className="section-title"><h2>휴대폰 알림 시험</h2></div>
        <PushCard role="senior" />

        <div className="grid3">
          {stats.map(([label, n]) => (
            <div key={label} className="stat"><b>{n ?? '…'}</b><span>{label}</span></div>
          ))}
        </div>

        <div className="section-title"><h2>사업자 확인</h2><span>{stores ? `대기 ${stores.filter((s) => s.biz_status === 'pending').length}곳` : ''}</span></div>
        {bizErr && <p role="alert" className="err">{bizErr}</p>}
        {stores?.length === 0 && <p className="small muted" style={{ margin: 0 }}>아직 가입한 가게가 없어요.</p>}
        {stores?.map((s) => (
          <div key={s.id} className="card" style={{ gap: 6 }}>
            <div className="row"><b>{s.name}</b><span className={`pill ${s.biz_status === 'verified' ? 'green' : s.biz_status === 'rejected' ? 'rose' : 'sun'}`}>{BIZ_STATUS_LABEL[s.biz_status]}</span></div>
            <div className="small muted">{s.category} · {s.address}</div>
            <div className="small">사업자번호 <b>{s.biz_no}</b> · <a href="https://www.hometax.go.kr" target="_blank" rel="noreferrer" style={{ color: 'var(--main)', fontWeight: 700 }}>홈택스에서 상태 조회</a></div>
            {s.biz_status === 'verified' && <button className="small tap link" type="button" style={{ alignSelf: 'flex-end' }} onClick={() => setBiz(s.id, 'pending')}>잘못 눌렀어요, 확인 전으로</button>}
            {s.biz_status !== 'verified' && (
              <div className="grid2">
                <button className="ghost" type="button" onClick={() => setBiz(s.id, 'verified')}>확인 완료</button>
                {s.biz_status !== 'rejected' && <button className="ghost" type="button" onClick={() => setBiz(s.id, 'rejected')}>확인 안 됨</button>}
              </div>
            )}
          </div>
        ))}

        <div className="section-title"><h2>직거래 의심 신호</h2><span>{signals ? `${signals.length}건` : ''}</span></div>
        <div className="card">
          {signals?.length === 0 && <div className="muted small">지금은 없어요. 최근 60일에 3번 이상 함께 일한 짝이 21일 넘게 앱에서 끊기면 여기에 떠요.</div>}
          {signals?.map((s) => (
            <div key={s.store_id + s.senior_id} className="row small" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
              <span>가게 {s.store_id.slice(0, 6)} · 일하는 분 {s.senior_id.slice(0, 6)}</span>
              <span className={`pill ${s.store_still_posting ? 'rose' : 'gray'}`}>{s.shifts}번 · {s.quiet_days}일째 조용</span>
            </div>
          ))}
        </div>
        <div className="section-title"><h2>확정 취소가 잦은 가게</h2><span>{unconfirms ? `${unconfirms.length}곳` : ''}</span></div>
        <div className="card">
          {unconfirms?.length === 0 && <div className="muted small">지금은 없어요. 최근 30일에 확정을 3번 넘게 취소한 가게가 여기에 떠요. 확정하면 전화번호가 보이기 때문에, 번호만 받아 가는지 살펴보세요. 일주일에 10번이 넘으면 자동으로 막혀요.</div>}
          {unconfirms?.map((u) => (
            <div key={u.store_id} className="row small" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
              <span>{u.store_name}</span>
              <span className="pill rose">{u.cnt}번 취소</span>
            </div>
          ))}
        </div>
        <button className="link" type="button" onClick={() => signOut().then(() => nav('/', { replace: true }))}>로그아웃</button>
      </div>
    </div>
  );
}

/** 미리보기 중 화면 위에 떠 있는 "관리자 화면으로" 버튼 */
export function PreviewBar() {
  const nav = useNavigate();
  return (
    <button type="button" className="no-print" onClick={() => nav('/admin')} style={{ position: 'fixed', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 40, border: 'none', borderRadius: 99, padding: '8px 16px', minHeight: 40, background: 'var(--ink)', color: '#fff', fontWeight: 700, fontSize: 14, boxShadow: '0 6px 16px rgba(0,0,0,.25)', cursor: 'pointer' }}>
      미리보기 중 · 관리자 화면으로
    </button>
  );
}
