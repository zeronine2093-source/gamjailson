import { describe, expect, it } from 'vitest';
import { toKorean, FALLBACK } from '../src/data/errors';

describe('toKorean', () => {
  it('keeps our Korean messages', () => expect(toKorean(new Error('QR이 맞지 않아요'))).toBe('QR이 맞지 않아요'));
  it('maps permission denied', () => expect(toKorean({ message: 'permission denied for table profiles', code: '42501' })).toMatch(/권한/));
  it('maps RLS', () => expect(toKorean({ message: 'new row violates row-level security policy for table "stores"' })).toMatch(/권한/));
  it('maps not allowed raise', () => expect(toKorean(new Error('not allowed'))).toMatch(/권한/));
  it('maps duplicate', () => expect(toKorean({ message: 'duplicate key value violates unique constraint', code: '23505' })).toBe('이미 등록된 정보예요.'));
  it('maps network', () => expect(toKorean(new TypeError('Failed to fetch'))).toMatch(/인터넷/));
  it('maps jwt', () => expect(toKorean({ message: 'JWT expired', code: 'PGRST301' })).toMatch(/로그인/));
  it('falls back', () => expect(toKorean(new Error('something odd'))).toBe(FALLBACK));
  it('never returns English', () => {
    for (const m of ['x', 'Internal Server Error', 'undefined', '']) expect(toKorean(new Error(m))).toMatch(/[가-힣]/);
  });
});
