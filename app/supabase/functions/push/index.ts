// 하루일손 휴대폰 알림(웹 푸시) 보내는 함수 — Supabase Edge Function 'push'
//
// - POST {"id": "<알림 id>"}: DB 트리거(pg_net)가 알림이 생길 때마다 불러요.
//   아직 안 보낸 10분 안의 알림만, 한 번만 보내요 (누가 다시 불러도 중복으로 안 가요).
// - GET: 앱이 휴대폰 알림을 켤 때 쓰는 공개 키를 돌려줘요.
// - 서명 키(VAPID)는 처음 실행될 때 이 함수가 직접 만들어 push_keys 표에 넣어요.
//   그래서 저장소나 대시보드 어디에도 비밀키를 붙여 넣을 필요가 없어요.
// - 암호화는 표준(RFC 8291 aes128gcm, VAPID RFC 8292)을 Web Crypto 로 직접 해요. 아이폰(사파리)도 받을 수 있어요.
// 배포: 대시보드 Edge Functions → 이름 push → 이 코드 붙여 넣기 → "Verify JWT" 끄기.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const APP_URL = 'https://zeronine2093-source.github.io/gamjailson/play/';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// --- webpush start (app/tests/webpush.test.ts 가 이 부분을 떼어 내 시험해요)
const enc = new TextEncoder();
const b64urlBytes = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** RFC 8291 (aes128gcm) 로 내용을 암호화해요. 받는 휴대폰만 풀 수 있어요. */
export async function encryptPayload(payload: Uint8Array, p256dh: string, authSecret: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const uaPublic = fromB64url(p256dh);
  const auth = fromB64url(authSecret);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))));
  const header = new Uint8Array(16 + 4 + 1 + 65);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = 65;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

/** RFC 8292 VAPID: 푸시 서버에 "하루일손이 보낸 알림"임을 서명으로 보여줘요 */
export async function vapidAuth(endpoint: string, privateJwk: JsonWebKey, publicKey: string, subject: string) {
  const head = b64urlBytes(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlBytes(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64urlBytes(sig)}, k=${publicKey}`;
}
/** 진짜 푸시 회사(구글·애플·모질라·마이크로소프트) 주소로만 보내요. 회원이 적어 낸 엉뚱한 주소로 서버가 요청하지 않게 */
export function isPushHost(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(u.hostname);
  } catch {
    return false;
  }
}
// --- webpush end

type Keys = { public_key: string; private_jwk: JsonWebKey };

async function keys(): Promise<Keys> {
  const got = await db.from('push_keys').select('public_key, private_jwk').eq('id', 1).maybeSingle();
  if (got.data) return got.data as Keys;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const private_jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const public_key = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
  // 동시에 두 번 만들어져도 먼저 들어간 하나만 남아요
  await db.from('push_keys').upsert({ id: 1, public_key, private_jwk }, { onConflict: 'id', ignoreDuplicates: true });
  const again = await db.from('push_keys').select('public_key, private_jwk').eq('id', 1).single();
  if (again.error) throw again.error;
  return again.data as Keys;
}

async function send(id: string) {
  // 한 번만 보내기: 아직 안 보낸 최근 알림을 '보냄'으로 바꾸면서 가져와요
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const claim = await db.from('notifications').update({ pushed_at: new Date().toISOString() })
    .eq('id', id).is('pushed_at', null).gte('created_at', since)
    .select('id, user_id, kind, title, body, link').maybeSingle();
  const n = claim.data as { id: string; user_id: string; kind: string; title: string; body: string; link: string } | null;
  if (!n) return { sent: 0, reason: 'already sent or not found' };
  const subs = ((await db.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', n.user_id)).data ?? []) as
    { endpoint: string; p256dh: string; auth: string }[];
  if (!subs.length) return { sent: 0, reason: 'no device' };
  const { private_jwk, public_key } = await keys();
  let sent = 0;
  for (const s of subs) {
    if (!isPushHost(s.endpoint)) continue;
    try {
      const body = await encryptPayload(enc.encode(JSON.stringify({ id: n.id, title: n.title, body: n.body, link: n.link, kind: n.kind })), s.p256dh, s.auth);
      const res = await fetch(s.endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          Authorization: await vapidAuth(s.endpoint, private_jwk, public_key, APP_URL),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(6 * 3600),
          Urgency: 'high',
        },
        body,
      });
      if (res.status === 404 || res.status === 410) {
        // 알림을 끈 휴대폰·지운 앱: 목록에서 빼요
        await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      } else if (res.ok) sent++;
      else console.warn('push failed', res.status, await res.text());
    } catch (e) {
      console.warn('push error', e);
    }
  }
  return { sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET') return json({ publicKey: (await keys()).public_key });
    if (req.method === 'POST') {
      const { id } = await req.json().catch(() => ({}));
      if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'bad id' }, 400);
      return json(await send(id));
    }
    return json({ error: 'method' }, 405);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
