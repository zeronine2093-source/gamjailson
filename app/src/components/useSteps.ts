import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * 한 화면 안의 단계를 브라우저 기록에 남겨요.
 * 휴대폰 뒤로 가기를 누르면 화면을 통째로 나가지 않고 앞 단계로 가고, 단계가 바뀌면 맨 위에서 시작해요.
 */
export function useSteps<T extends string | number>(first: T) {
  const nav = useNavigate();
  const loc = useLocation();
  const st = loc.state as { step?: T; pushed?: boolean } | null;
  const step = st?.step ?? first;
  const here = loc.pathname + loc.search;
  const go = useCallback((to: T, replace = false) => nav(here, { replace, state: { step: to, pushed: !replace } }), [nav, here]);
  /** 앞 단계로. 이 화면에서 넘어온 단계면 기록을 되돌리고, 아니면 자리만 바꿔요 */
  const back = useCallback((to: T) => (st?.pushed ? nav(-1) : go(to, true)), [st?.pushed, nav, go]);
  return { step, go, back };
}
