// 하루일손(토스 앱인토스) 로그인 함수 — Supabase Edge Function 'toss-login'
//
// - POST /toss-login {"authorizationCode","referrer"}
//     토스 서버에 직접 확인(클라이언트 인증서 mTLS) → 회원 식별값(userKey)으로 우리 계정을 찾거나 만들고
//     한 번만 쓸 수 있는 로그인 토큰(tokenHash)을 돌려줘요. 앱은 그걸로 supabase.auth.verifyOtp 를 불러요.
// - POST /toss-login {"action":"withdraw"} + 로그인 토큰: 탈퇴하고 토스 로그인 연결도 끊어요.
// - GET·POST /toss-login/unlink: 토스 앱에서 연결을 끊으면 토스가 불러요 (Basic 인증 필수). 로그인을 끊고 탈퇴 처리해요 (0022 toss_unlink).
//
// 비밀값 (대시보드 Edge Functions → Secrets. 저장소에는 절대 넣지 않아요):
//   TOSS_MTLS_CERT, TOSS_MTLS_KEY   콘솔에서 받은 <이름>_public.crt, <이름>_private.key 내용
//   TOSS_DECRYPT_KEY, TOSS_DECRYPT_AAD   콘솔 "이메일로 복호화 키 받기"로 온 값
//   TOSS_UNLINK_AUTH   콘솔 콜백 설정에 넣은 Basic 인증 값 (아이디:비밀번호)
// 배포할 때 Verify JWT 는 꺼요 (로그인 전에 부르고, 토스 콜백에는 우리 토큰이 없어요). 설정 순서: docs/SETUP-TOSS.md
import { createClient } from 'npm:@supabase/supabase-js@2';
import { decryptField, koreanAge, pem, phoneLabel, sameSecret } from './toss.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const db = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const BASE = 'https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/user/oauth2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ ok: false, message }, status);

let http: Deno.HttpClient | undefined;
/** 토스 서버는 우리 인증서가 있어야만 답해요. (Deno 2 부터 이름이 cert/key. 예전 certChain/privateKey 는 조용히 무시돼요) */
function client(): Deno.HttpClient {
  return (http ??= Deno.createHttpClient({ cert: pem(Deno.env.get('TOSS_MTLS_CERT')!), key: pem(Deno.env.get('TOSS_MTLS_KEY')!) }));
}
const ready = () => ['TOSS_MTLS_CERT', 'TOSS_MTLS_KEY', 'TOSS_DECRYPT_KEY', 'TOSS_DECRYPT_AAD'].every((k) => Deno.env.get(k));

// deno-lint-ignore no-explicit-any
async function toss(path: string, init: RequestInit): Promise<any> {
  const r = await fetch(`${Deno.env.get('TOSS_API_BASE') ?? BASE}/${path}`, { ...init, client: client(), signal: AbortSignal.timeout(10_000) } as RequestInit);
  const b = await r.json().catch(() => null);
  if (!r.ok || b?.resultType !== 'SUCCESS') {
    // 응답에 개인정보가 섞일 수 있어 오류 코드만 남겨요
    console.error('toss', path, r.status, b?.error?.errorCode ?? b?.error ?? 'unknown');
    throw new Error('toss');
  }
  return b.success;
}

const emailOf = (userKey: string) => `toss-${userKey}@toss.gamjailson.invalid`; // 메일이 가지 않는 내부용 주소

/** userKey 에 연결된 우리 계정. 없으면 만들어요 */
async function accountFor(userKey: string): Promise<string> {
  const find = async () => {
    const { data, error } = await db.from('toss_accounts').select('user_id').eq('user_key', userKey).maybeSingle();
    if (error) throw error;
    return data?.user_id as string | undefined;
  };
  const had = await find();
  if (had) return had;
  const made = await db.auth.admin.createUser({ email: emailOf(userKey), email_confirm: true, app_metadata: { login: 'toss' } });
  if (made.error) {
    // 두 번 눌러 동시에 만든 경우: 먼저 만든 쪽을 써요
    await new Promise((r) => setTimeout(r, 500));
    const again = await find();
    if (again) return again;
    // 계정만 만들고 연결 전에 끊긴 경우: 이 함수가 만든 계정(app_metadata 는 사용자가 못 바꿔요)일 때만 이어 써요
    const left = await db.auth.admin.generateLink({ type: 'magiclink', email: emailOf(userKey) });
    if (left.error || left.data.user.app_metadata?.login !== 'toss') throw made.error;
    return await connect(userKey, left.data.user.id);
  }
  return await connect(userKey, made.data.user.id);
}

async function connect(userKey: string, uid: string): Promise<string> {
  const { error } = await db.from('toss_accounts').insert({ user_key: userKey, user_id: uid });
  if (error) throw error; // 다음 로그인 때 accountFor 가 이어서 연결해요
  return uid;
}

async function login(body: { authorizationCode?: unknown; referrer?: unknown }) {
  const code = String(body.authorizationCode ?? '');
  const referrer = String(body.referrer ?? '');
  if (!code || code.length > 2000 || !['DEFAULT', 'SANDBOX'].includes(referrer)) return fail('토스 로그인 정보가 맞지 않아요. 다시 해 주세요');
  const headers = { 'Content-Type': 'application/json' };
  const token = await toss('generate-token', { method: 'POST', headers, body: JSON.stringify({ authorizationCode: code, referrer }) });
  const me = await toss('login-me', { headers: { ...headers, Authorization: `Bearer ${token.accessToken}` } });
  const userKey = String(me.userKey ?? '');
  if (!/^\d+$/.test(userKey)) throw new Error('userKey');

  const key = Deno.env.get('TOSS_DECRYPT_KEY')!;
  const aad = Deno.env.get('TOSS_DECRYPT_AAD')!;
  const [name, phone, birthday] = await Promise.all([me.name, me.phone, me.birthday].map((v) => decryptField(v, key, aad)));
  const age = birthday ? koreanAge(birthday) : null;
  if (age === null) return fail('나이를 확인할 수 없어요. 토스 로그인에서 생년월일 제공에 동의해 주세요', 403);
  if (age < 18) return fail('만 18세 이상부터 쓸 수 있어요', 403);

  const uid = await accountFor(userKey);
  const { error: seen } = await db.from('toss_accounts').update({ last_login_at: new Date().toISOString(), unlinked_at: null }).eq('user_key', userKey);
  if (seen) throw seen;
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email: emailOf(userKey) });
  if (link.error) throw link.error;
  if (link.data.user.id !== uid) throw new Error('account mismatch');
  return json({ ok: true, tokenHash: link.data.properties.hashed_token, name: name ?? '', phone: phoneLabel(phone) });
}

async function withdraw(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  const { data: u } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!u?.user) return fail('다시 로그인해 주세요', 401);
  const { data: acc, error: e1 } = await db.from('toss_accounts').select('user_key').eq('user_id', u.user.id).maybeSingle();
  if (e1) throw e1;
  // 본인 권한으로 탈퇴: 진행 중인 근무가 있으면 여기서 막혀요 (0016 withdraw_account)
  const mine = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { error } = await mine.rpc('withdraw_account');
  if (error) return fail(/[가-힣]/.test(error.message) ? error.message : '탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요', 409);
  if (acc) {
    // 우리 쪽 탈퇴는 끝났으니, 토스 연결 끊기가 실패해도 탈퇴는 성공이에요
    await toss('access/remove-by-user-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: `{"userKey":${acc.user_key}}` }).catch((e) => console.error('toss disconnect failed', e instanceof Error ? e.name : 'error'));
  }
  return json({ ok: true });
}

async function unlink(req: Request) {
  const want = Deno.env.get('TOSS_UNLINK_AUTH');
  const got = (req.headers.get('Authorization') ?? '').replace(/^Basic\s+/i, '');
  if (!want || !(await sameSecret(got, btoa(want)))) return fail('unauthorized', 401);
  const q = req.method === 'GET' ? Object.fromEntries(new URL(req.url).searchParams) : await req.json().catch(() => ({}));
  const userKey = String(q.userKey ?? '');
  if (!/^\d+$/.test(userKey)) return fail('userKey');
  const { error } = await db.rpc('toss_unlink', { p_user_key: userKey });
  if (error) throw error;
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    if (new URL(req.url).pathname.endsWith('/unlink')) return await unlink(req);
    if (req.method !== 'POST') return fail('잘못된 요청이에요', 405);
    if (!ready()) return fail('토스 로그인은 아직 준비 중이에요', 503);
    const body = await req.json().catch(() => ({}));
    return body.action === 'withdraw' ? await withdraw(req) : await login(body);
  } catch (e) {
    console.error('toss-login', e instanceof Error ? e.message : (e as { code?: string })?.code ?? 'error');
    return fail('토스 로그인을 마치지 못했어요. 잠시 뒤 다시 해 주세요', 502);
  }
});
