import { toKorean } from './errors';

// 불러오기에 실패한 화면들을 모아 두고, 한 번에 다시 불러와요 (화면 위 '다시 시도' 막대가 써요)
const failed = new Map<() => void, string>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

export function reportLoadFailure(retry: () => void, err: unknown) {
  failed.set(retry, toKorean(err));
  tell();
}

export function clearLoadFailure(retry: () => void) {
  if (failed.delete(retry)) tell();
}

/** 실패가 있으면 첫 번째 안내 문구, 없으면 빈 문자열 */
export function loadFailureMessage(): string {
  return failed.values().next().value ?? '';
}

export function retryLoads() {
  [...failed.keys()].forEach((retry) => retry());
}

export function subscribeLoadFailures(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
