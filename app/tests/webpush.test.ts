// 서버 함수 push 의 암호화를 떼어 내서, 휴대폰이 받는 쪽처럼 직접 풀어 봐요 (RFC 8291)
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';

type Push = {
  encryptPayload(p: Uint8Array, p256dh: string, auth: string): Promise<Uint8Array>;
  vapidAuth(endpoint: string, jwk: JsonWebKey, pub: string, subject: string): Promise<string>;
  isPushHost(endpoint: string): boolean;
};
const src = readFileSync(new URL('../supabase/functions/push/index.ts', import.meta.url), 'utf8');
const part = src.slice(src.indexOf('// --- webpush start'), src.indexOf('// --- webpush end'));
const js = stripTypeScriptTypes(part);
const push = (await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)) as Push;
const hmac = (k: Uint8Array, d: Uint8Array) => createHmac('sha256', k).update(d).digest();

describe('휴대폰 알림 서버 함수', () => {
  it('받는 휴대폰만 내용을 풀 수 있어요', async () => {
    const phone = createECDH('prime256v1');
    phone.generateKeys();
    const auth = Buffer.from('0123456789abcdef');
    const text = JSON.stringify({ title: '확정됐어요', body: '내일 11:00' });
    const msg = Buffer.from(await push.encryptPayload(Buffer.from(text), phone.getPublicKey('base64url'), auth.toString('base64url')));
    const salt = msg.subarray(0, 16);
    const server = msg.subarray(21, 86);
    const ikm = hmac(hmac(auth, phone.computeSecret(server)), Buffer.concat([Buffer.from('WebPush: info\0'), phone.getPublicKey(), server, Buffer.from([1])]));
    const prk = hmac(salt, ikm);
    const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
    const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
    const d = createDecipheriv('aes-128-gcm', cek, nonce);
    d.setAuthTag(msg.subarray(-16));
    const plain = Buffer.concat([d.update(msg.subarray(86, -16)), d.final()]);
    expect(plain.at(-1)).toBe(2);
    expect(plain.subarray(0, -1).toString()).toBe(text);
  });

  it('보낸 곳 서명이 맞아요', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const head = await push.vapidAuth('https://fcm.googleapis.com/fcm/send/x', jwk, 'PUB', 'https://example.com');
    const [h, c, sig] = head.match(/t=([^,]+)/)![1].split('.');
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, format: 'jwk' });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(c, 'base64url').toString()).aud).toBe('https://fcm.googleapis.com');
  });

  it('진짜 푸시 회사 주소로만 보내요', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/b', 'https://updates.push.services.mozilla.com/wpush/v2/c', 'https://wns2-pn1p.notify.windows.com/w/d']) expect(push.isPushHost(ok)).toBe(true);
    for (const no of ['https://example.com/a', 'http://fcm.googleapis.com/a', 'https://fcm.googleapis.com.evil.io/', 'https://evilpush.apple.com/', 'https://169.254.169.254/', 'https://fcm.googleapis.com:8443/', 'x']) expect(push.isPushHost(no)).toBe(false);
  });
});
