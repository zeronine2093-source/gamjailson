// 확정 방식 (사용자 결정 2026-12-12): 기본은 사장님이 지원자를 골라 확정.
// 사장님이 켜면 "선착순 바로 확정", "단골(이 가게에서 2번 이상 일한 분) 바로 확정".
export interface ConfirmSettings {
  autoFirst: boolean;
  autoRegulars: boolean;
}

export const REGULAR_MIN_SHIFTS = 2;

export const DEFAULT_CONFIRM: ConfirmSettings = { autoFirst: false, autoRegulars: false };

/** 지원이 들어왔을 때 바로 확정할지 */
export function shouldAutoConfirm(s: ConfirmSettings, opts: { completedHere: number; taken: number; headcount: number }): boolean {
  if (opts.taken >= opts.headcount) return false;
  if (s.autoFirst) return true;
  return s.autoRegulars && opts.completedHere >= REGULAR_MIN_SHIFTS;
}

export function confirmModeLabel(s: ConfirmSettings): string {
  if (s.autoFirst) return '선착순 바로 확정';
  if (s.autoRegulars) return '단골은 바로 확정';
  return '사장님이 골라서 확정';
}
