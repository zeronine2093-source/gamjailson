import { createCipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptField, koreanAge, pem, phoneLabel, sameSecret } from '../supabase/functions/toss-login/toss';
import { storeQrPath } from '../src/data/toss';

const seal = (text: string, key: Buffer, aad: string) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
};

describe('토스 로그인', () => {
  const key = randomBytes(32);
  it('토스가 준 암호문을 풀고, AAD가 다르면 거절해요', async () => {
    const v = seal('홍길동', key, 'AAD');
    expect(await decryptField(v, key.toString('base64'), 'AAD')).toBe('홍길동');
    await expect(decryptField(v, key.toString('base64'), 'OTHER')).rejects.toThrow();
    expect(await decryptField(null, key.toString('base64'), 'AAD')).toBeNull();
  });
  it('만 나이는 한국 날짜로 세요', () => {
    expect(koreanAge('20081223', new Date('2026-12-22T14:59:00Z'))).toBe(17); // 한국 12월 22일
    expect(koreanAge('20081223', new Date('2026-12-22T15:00:00Z'))).toBe(18); // 한국 12월 23일
    expect(koreanAge('2008')).toBeNull();
  });
  it('전화번호·인증서·비밀값', async () => {
    expect(phoneLabel('01012345678')).toBe('010-1234-5678');
    expect(phoneLabel('+82 10-1234-5678')).toBe('010-1234-5678');
    expect(phoneLabel(null)).toBe('');
    expect(pem('a\\nb')).toBe('a\nb\n');
    expect(await sameSecret('x', 'x')).toBe(true);
    expect(await sameSecret('x', 'y')).toBe(false);
  });
  it('가게 QR만 출근 주소로 바꿔요', () => {
    expect(storeQrPath('https://a.b/play/#/s/qr?c=store-1&k=abc')).toBe('/s/qr?c=store-1&k=abc');
    expect(storeQrPath('https://a.b/')).toBeNull();
    expect(storeQrPath('https://a.b/#/s/qr?c=1')).toBeNull();
  });
});
