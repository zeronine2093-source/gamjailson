import { afterEach, describe, expect, it, vi } from 'vitest';
import { ieyo, wa } from '../src/domain/josa';
import { dayLabel } from '../src/components/ui';

afterEach(() => { vi.useRealTimers(); });

describe('조사', () => {
  it('받침에 따라 이에요/예요, 과/와', () => {
    expect(ieyo('재료 손질, 주방 정리')).toBe('재료 손질, 주방 정리예요');
    expect(ieyo('홀 서빙')).toBe('홀 서빙이에요');
    expect(ieyo('매장 보조(진열·포장)')).toBe('매장 보조(진열·포장)예요');
    expect(wa('가게')).toBe('가게와');
    expect(wa('현장')).toBe('현장과');
  });
});

describe('날짜 표시', () => {
  it('오늘·내일은 말로, 해가 바뀌어도 맞게', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T23:55:00+09:00') });
    expect(dayLabel('2026-12-31')).toBe('오늘 (목)');
    expect(dayLabel('2027-01-01')).toBe('내일 (금)');
    expect(dayLabel('2027-01-02')).toBe('1월 2일 (토)');
    vi.setSystemTime(new Date('2027-01-01T00:05:00+09:00'));
    expect(dayLabel('2027-01-01')).toBe('오늘 (금)');
  });
});
