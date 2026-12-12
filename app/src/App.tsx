import { useEffect, useState } from 'react';
import { HashRouter, MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { live, loadSession, session } from './data';
import { toKorean } from './data/errors';
import Onboard from './screens/Onboard';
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

export default function App() {
  return (
    <Router>
      <ErrorToast />
      {live && <SessionGate />}
      <Routes>
        <Route path="/onboard" element={<Onboard />} />
        <Route path="/" element={<Start />} />
        <Route path="/s/jobs" element={<Jobs />} />
        <Route path="/s/jobs/:id" element={<Detail />} />
        <Route path="/s/shifts" element={<Shifts />} />
        <Route path="/s/work/:id" element={<Work />} />
        <Route path="/s/done/:id" element={<Done />} />
        <Route path="/s/me" element={<Me />} />
        <Route path="/o/post" element={<Post />} />
        <Route path="/o/jobs" element={<JobList />} />
        <Route path="/o/jobs/:id" element={<Applicants />} />
        <Route path="/o/today" element={<Today />} />
        <Route path="/o/review/:id" element={<Review />} />
        <Route path="/o/docs" element={<Docs />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

/** 실제 모드: 로그인 상태에 따라 첫 화면을 정해요 */
function SessionGate() {
  const nav = useNavigate();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) return;
    loadSession().then((s) => {
      setDone(true);
      if (s === 'none') nav('/', { replace: true });
      else if (s === 'onboard') nav('/onboard', { replace: true });
      else if (location.hash === '' || location.hash === '#/') nav(session.role === 'owner' ? '/o/today' : '/s/jobs', { replace: true });
    });
  }, [done, nav]);
  return null;
}
