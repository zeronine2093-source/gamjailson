import { describe, expect, it } from 'vitest';
import { overlaps } from '../src/domain/chain';

describe('같은 시간에 겹치는 일', () => {
  const base = { date: '2026-12-23', start: '10:00', end: '14:00' };
  it('시간이 겹치면 참', () => {
    expect(overlaps(base, { ...base, start: '13:00', end: '15:00' })).toBe(true);
    expect(overlaps(base, { ...base, start: '11:00', end: '12:00' })).toBe(true);
  });
  it('이어지는 시간이나 다른 날은 거짓', () => {
    expect(overlaps(base, { ...base, start: '14:00', end: '15:00' })).toBe(false);
    expect(overlaps(base, { ...base, date: '2026-12-24' })).toBe(false);
  });
});
