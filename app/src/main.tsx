import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { listenNativeLogin } from './data/supabase';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';

const start = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );

if (__TOSS__) {
  import('./data/toss').then((m) => {
    m.initToss();
    start();
  });
} else {
  listenNativeLogin();
  start();
}
