import { useEffect, useRef } from 'react';

/** 겹쳐 있는 화면들의 뒤로 가기. 맨 위 하나만 반응해요 (약관 창을 닫을 때 가입 단계까지 뒤로 가지 않게) */
const stack: { current: () => void }[] = [];

/** 토스 위쪽 바·안드로이드 뒤로 가기를 active 인 동안 대신 처리해요. 다른 빌드에서는 아무 일도 안 해요. */
export function useTossBack(active: boolean, onBack: () => void) {
  const fn = useRef(onBack);
  fn.current = onBack;
  useEffect(() => {
    if (!__TOSS__ || !active) return;
    const me = fn;
    stack.push(me);
    let off: (() => void) | undefined;
    let gone = false;
    import('../data/toss').then((m) => {
      if (!gone) off = m.onTossBack(() => { if (stack[stack.length - 1] === me) me.current(); });
    });
    return () => {
      gone = true;
      stack.splice(stack.indexOf(me), 1);
      off?.();
    };
  }, [active]);
}
