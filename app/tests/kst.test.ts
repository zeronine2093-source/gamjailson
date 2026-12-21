import { describe, expect, it } from 'vitest';
import { kstDate, kstMonth } from '../src/domain/kst';

describe('한국 날짜', () => {
  it('오전 9시 전에도 오늘 날짜예요 (UTC로는 어제)', () => {
    expect(kstDate(new Date('2026-12-22T08:00:00+09:00'))).toBe('2026-12-22');
    expect(kstDate(new Date('2026-12-22T00:00:00+09:00'))).toBe('2026-12-22');
    expect(kstDate(new Date('2026-12-21T23:59:59+09:00'))).toBe('2026-12-21');
  });
  it('1일 새벽에도 이번 달이에요', () => {
    expect(kstMonth(new Date('2027-01-01T06:00:00+09:00'))).toBe('2027-01');
  });
});
