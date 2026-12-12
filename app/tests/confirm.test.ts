import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIRM, confirmModeLabel, shouldAutoConfirm } from '../src/domain/confirm';

describe('확정 방식', () => {
  const base = { completedHere: 0, taken: 0, headcount: 2 };
  it('기본은 사장님이 골라서 확정', () => {
    expect(shouldAutoConfirm(DEFAULT_CONFIRM, base)).toBe(false);
    expect(confirmModeLabel(DEFAULT_CONFIRM)).toBe('사장님이 골라서 확정');
  });
  it('선착순이면 인원 차기 전까지 바로 확정', () => {
    const s = { autoFirst: true, autoRegulars: false };
    expect(shouldAutoConfirm(s, base)).toBe(true);
    expect(shouldAutoConfirm(s, { ...base, taken: 2 })).toBe(false);
  });
  it('단골은 2번 이상 일한 분만 바로 확정', () => {
    const s = { autoFirst: false, autoRegulars: true };
    expect(shouldAutoConfirm(s, { ...base, completedHere: 1 })).toBe(false);
    expect(shouldAutoConfirm(s, { ...base, completedHere: 2 })).toBe(true);
  });
});
