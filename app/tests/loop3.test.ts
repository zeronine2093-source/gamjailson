import { describe, expect, it } from 'vitest';
import { overlaps } from '../src/domain/chain';
import { countByJob } from '../src/domain/confirm';

describe('공고별 인원', () => {
  it('기다리는 분과 확정한 분을 나눠 세고 취소는 빼요', () => {
    expect(countByJob([{ jobId: 'a', status: 'applied' }, { jobId: 'a', status: 'confirmed' }, { jobId: 'a', status: 'cancelled' }, { jobId: 'b', status: 'completed' }])).toEqual({ a: { applied: 1, confirmed: 1 }, b: { applied: 0, confirmed: 1 } });
  });
});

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
