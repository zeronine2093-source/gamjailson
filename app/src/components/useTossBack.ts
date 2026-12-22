import { useEffect, useRef } from 'react';

/** 토스 위쪽 바·안드로이드 뒤로 가기를 active 인 동안 대신 처리해요. 다른 빌드에서는 아무 일도 안 해요. */
export function useTossBack(active: boolean, onBack: () => void) {
  const fn = useRef(onBack);
  fn.current = onBack;
  useEffect(() => {
    if (!__TOSS__ || !active) return;
    let off: (() => void) | undefined;
    let gone = false;
    import('../data/toss').then((m) => {
      if (!gone) off = m.onTossBack(() => fn.current());
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [active]);
}
