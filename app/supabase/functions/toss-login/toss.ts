// 토스 로그인에서 쓰는 순수 함수들 (tests/tossLogin.test.ts 에서 시험해요)

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** 토스가 암호화해서 준 이름·전화번호·생일 풀기. AES-256-GCM, 앞 12바이트가 IV, 뒤 16바이트가 태그 */
export async function decryptField(value: string | null | undefined, keyB64: string, aad: string): Promise<string | null> {
  if (!value) return null;
  const raw = bytes(value);
  const key = await crypto.subtle.importKey('raw', bytes(keyB64), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: new TextEncoder().encode(aad), tagLength: 128 },
    key,
    raw.slice(12),
  );
  return new TextDecoder().decode(plain);
}

/** 만 나이 (한국 날짜 기준). birth: yyyyMMdd */
export function koreanAge(birth: string, now = new Date()): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(birth);
  if (!m) return null;
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const md = (kst.getUTCMonth() + 1) * 100 + kst.getUTCDate();
  return kst.getUTCFullYear() - Number(m[1]) - (md < Number(m[2]) * 100 + Number(m[3]) ? 1 : 0);
}

/** 010-0000-0000 모양으로 */
export function phoneLabel(v: string | null): string {
  const d = (v ?? '').replace(/\D/g, '').replace(/^82/, '0');
  return /^010\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : '';
}

/** 비밀값에 줄바꿈이 \n 글자로 들어갔어도 읽을 수 있게 */
export const pem = (v: string) => v.replace(/\\n/g, '\n').trim() + '\n';

/** 토스가 콜백에 붙이는 Basic 인증이 콘솔에 넣은 값과 같은지 (길이·글자 비교 시간이 새지 않게 해시로 비교) */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
