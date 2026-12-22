import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';
import { HashRouter, MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { live, loadSession, needsLogin, rememberNext, session, stopPreview, takeNext } from './data';
import { useLocation } from 'react-router-dom';
import { supabase } from './data/supabase';
import { toKorean } from './data/errors';
import { loadFailureMessage, retryLoads, subscribeLoadFailures } from './data/loadFailures';
import Onboard from './screens/Onboard';
import QrPrint from './screens/owner/QrPrint';
import QrCheckin from './screens/senior/QrCheckin';
import Verify from './screens/Verify';
import Legal from './screens/Legal';
import Consent from './screens/Consent';
import Withdraw from './screens/Withdraw';
import Alarms from './screens/Alarms';
import Help from './screens/Help';
import Report from './screens/Report';
import { syncPush } from './data/push';
import Admin, { PreviewBar } from './screens/admin/Admin';
import Start from './screens/senior/Start';
import Jobs from './screens/senior/Jobs';
import Detail from './screens/senior/Detail';
import Shifts from './screens/senior/Shifts';
import Work from './screens/senior/Work';
import Done from './screens/senior/Done';
import Me from './screens/senior/Me';
import Post from './screens/owner/Post';
import JobList from './screens/owner/JobList';
import Applicants from './screens/owner/Applicants';
import Today from './screens/owner/Today';
import Review from './screens/owner/Review';
import Docs from './screens/owner/Docs';
import EditStore from './screens/owner/EditStore';
import EditProfile from './screens/EditProfile';
import Contract from './screens/Contract';
import WrongRole from './screens/WrongRole';
import { wrongRole } from './domain/access';
import ScrollManager from './components/ScrollManager';

// HashRouter: 무료 정적 호스팅(GitHub Pages 등)에서 새로고침해도 404가 안 나요.
// VITE_ROUTER=memory: 주소를 못 바꾸는 미리보기(샌드박스) 환경용.
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : HashRouter;

// 버튼에서 난 오류가 조용히 묻히지 않도록, 처리 안 된 오류를 한국어 알림으로 보여줘요.
function ErrorToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const onRejection = (ev: PromiseRejectionEvent) => {
      ev.preventDefault();
      setMsg(toKorean(ev.reason));
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 5000);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return (
    <div role="alert" className="toast" onClick={() => setMsg('')}>{msg}</div>
  );
}

/** 내용을 못 불러왔을 때: '불러오는 중'에 멈추지 않고 이유와 다시 시도 버튼을 보여줘요 */
function LoadErrorBar() {
  const msg = useSyncExternalStore(subscribeLoadFailures, loadFailureMessage);
  if (!msg) return null;
  return (
    <div role="alert" className="load-error">
      <span>{msg}</span>
      <button type="button" onClick={retryLoads}>다시 시도</button>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <ScrollManager />
      <ErrorToast />
      <LoadErrorBar />
      {live && <PreviewWatcher />}
      <main style={{ display: 'contents' }}>{live ? <SessionGate><AppRoutes /></SessionGate> : <AppRoutes />}</main>
    </Router>
  );
}

/** 실제 모드: 로그인 상태에 따라 첫 화면을 정해요 */
function SessionGate({ children }: { children: ReactElement }) {
  const nav = useNavigate();
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (done) return;
    setErr('');
    loadSession().then((s) => {
      setDone(true);
      const atHome = location.hash === '' || location.hash === '#/';
      // 약관·개인정보처리방침은 로그인 없이 누구나 (스토어 등록·가입 전 확인용)
      if (location.hash.startsWith('#/legal')) return;
      // 본인인증 화면(휴대폰에서 인증하고 돌아온 경우 포함)은 가입을 마친 사람이면 그대로 둬요
      if (location.hash.startsWith('#/verify') && (s === 'ready' || s === 'admin')) return;
      if (s === 'none') {
        // 가입한 회원만 둘러볼 수 있어요: 하려던 화면은 기억해 두고 로그인부터
        if (!atHome) {
          needsLogin(location.hash.slice(1));
          nav('/', { replace: true });
        }
      } else if (s === 'onboard') nav('/onboard', { replace: true });
      else if (s === 'consent') {
        if (!atHome && !location.hash.startsWith('#/consent')) rememberNext(location.hash.slice(1));
        nav('/consent', { replace: true });
      } else if (s === 'admin') { if (!session.preview) nav('/admin', { replace: true }); }
      else {
        syncPush();
        const next = takeNext();
        if (next) nav(next, { replace: true });
        else if (atHome) nav(session.role === 'owner' ? '/o/today' : '/s/jobs', { replace: true });
      }
    }).catch((e) => setErr(toKorean(e)));
  }, [done, nav, tries]);
  if (done) return children;
  return (
    <div className="phone">
      {!err && <p className="opening" role="status">하루일손을 여는 중이에요…</p>}
      {err && (
        <div className="body" role="alert" style={{ justifyContent: 'center', gap: 16 }}>
          <h1 style={{ fontSize: 26 }}>내 정보를 못 불러왔어요</h1>
          <p style={{ margin: 0 }}>{err}</p>
          <button className="big" type="button" onClick={() => setTries(tries + 1)}>다시 시도</button>
        </div>
      )}
    </div>
  );
}

/** 로그인이 필요한 화면: 손님이면 로그인 화면으로 보내고, 끝나면 돌아와요 */
function Need({ children }: { children: ReactElement }) {
  const loc = useLocation();
  if (live && needsLogin(loc.pathname + loc.search)) return <Navigate to="/" replace />;
  return children;
}

/** 관리자 화면에 들어오면 미리보기를 끄고 실제 데이터로 돌아와요 */
function AdminRoute() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => {
      stopPreview(data.user?.id ?? '');
      setReady(true);
    });
  }, []);
  return ready ? <Admin /> : null;
}

function PreviewWatcher() {
  const loc = useLocation();
  return session.preview && loc.pathname !== '/admin' ? <PreviewBar /> : null;
}

function AppRoutes() {
  const loc = useLocation();
  const wrong = live && !session.preview && !session.guest ? wrongRole(session.role, loc.pathname) : null;
  if (wrong) return <WrongRole role={wrong} />;
  return (
    <Routes>
      <Route path="/onboard" element={<Onboard />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/legal/:doc" element={<Legal />} />
      <Route path="/consent" element={<Consent />} />
      <Route path="/alarms" element={<Need><Alarms /></Need>} />
      <Route path="/withdraw" element={<Need><Withdraw /></Need>} />
      <Route path="/help" element={<Need><Help /></Need>} />
      <Route path="/report" element={<Need><Report /></Need>} />
      <Route path="/admin" element={<AdminRoute />} />
      <Route path="/" element={<Start />} />
      <Route path="/s/jobs" element={<Jobs />} />
      <Route path="/s/jobs/:id" element={<Detail />} />
      <Route path="/s/shifts" element={<Need><Shifts /></Need>} />
      <Route path="/s/work/:id" element={<Need><Work /></Need>} />
      <Route path="/s/done/:id" element={<Need><Done /></Need>} />
      <Route path="/s/me" element={<Need><Me /></Need>} />
      <Route path="/o/post" element={<Post />} />
      <Route path="/o/jobs" element={<Need><JobList /></Need>} />
      <Route path="/o/jobs/:id" element={<Need><Applicants /></Need>} />
      <Route path="/o/jobs/:id/edit" element={<Need><Post /></Need>} />
      <Route path="/o/today" element={<Need><Today /></Need>} />
      <Route path="/o/review/:id" element={<Need><Review /></Need>} />
      <Route path="/o/docs" element={<Need><Docs /></Need>} />
      <Route path="/o/qr" element={<Need><QrPrint /></Need>} />
      <Route path="/o/store" element={<Need><EditStore /></Need>} />
      <Route path="/my-info" element={<Need><EditProfile /></Need>} />
      <Route path="/contract/:id" element={<Need><Contract /></Need>} />
      <Route path="/s/qr" element={<Need><QrCheckin /></Need>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
