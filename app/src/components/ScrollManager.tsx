import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const saved = new Map<string, number>();
/** 방문한 순서대로의 화면 주소 (브라우저 기록의 idx 와 같은 자리) */
const trail: string[] = [];
const idx = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** 바로 앞 화면이 to 인지 */
export const cameFrom = (to: string) => idx() > 0 && trail[idx() - 1] === to;

/** 새 화면은 맨 위에서, 뒤로 가면 보던 자리에서 시작해요 (목록은 늦게 불러와서 길이가 찰 때까지 잠깐 기다려요) */
export default function ScrollManager() {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    history.scrollRestoration = 'manual';
  }, []);
  useLayoutEffect(() => {
    trail[idx()] = pathname;
    const y = type === 'POP' ? saved.get(key) ?? 0 : 0;
    window.scrollTo(0, y);
    let raf = 0;
    const until = performance.now() + 1500;
    const stop = () => cancelAnimationFrame(raf);
    if (y > 0) {
      const again = () => {
        if (Math.abs(window.scrollY - y) < 2 || performance.now() > until) return;
        window.scrollTo(0, y);
        raf = requestAnimationFrame(again);
      };
      raf = requestAnimationFrame(again);
      // 손으로 움직이기 시작하면 끼어들지 않아요
      window.addEventListener('touchstart', stop, { once: true, passive: true });
      window.addEventListener('wheel', stop, { once: true, passive: true });
    }
    const remember = () => saved.set(key, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      stop();
      window.removeEventListener('scroll', remember);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('wheel', stop);
    };
  }, [key, pathname, type]);
  return null;
}
