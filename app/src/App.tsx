import { HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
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

export default function App() {
  return (
    <Router>
      <Routes>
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
