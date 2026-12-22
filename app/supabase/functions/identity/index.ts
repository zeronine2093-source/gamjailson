// 하루일손 휴대폰 본인인증 확인 함수 — Supabase Edge Function 'identity'
//
// - POST {"identityVerificationId": "..."} + 로그인 토큰(Authorization: Bearer ...)
//   앱이 포트원 인증 창을 닫은 뒤 불러요. 이 함수가 포트원 서버에 결과를 직접 물어봐서,
//   진짜로 "인증 완료"일 때만 identity_verifications 표에 저장해요. (앱이 보낸 결과는 믿지 않아요)
// - 인증 id 는 앱이 "iv_<내 사용자 id>_<무작위>" 로 만들어요. 다른 사람의 인증 id 를 가져와 쓸 수 없게 여기서 확인해요.
// - 필요한 비밀값 (대시보드 Edge Functions → Secrets 에서 넣기, 저장소에는 절대 넣지 않아요):
//     PORTONE_API_SECRET  포트원 콘솔 → 연동 정보 → V2 API Secret
//     PORTONE_STORE_ID    (선택) 상점 아이디 store-...
// 배포: 대시보드 Edge Functions → 이름 identity → 이 코드 붙여 넣기 (Verify JWT 는 켜 둬도 돼요).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ ok: false, message }, status);

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 만 나이 */
function age(birth: string, today = new Date()) {
  const [y, m, d] = birth.split('-').map(Number);
  const kst = new Date(today.getTime() + 9 * 3600_000);
  let a = kst.getUTCFullYear() - y;
  if (kst.getUTCMonth() + 1 < m || (kst.getUTCMonth() + 1 === m && kst.getUTCDate() < d)) a--;
  return a;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return fail('잘못된 요청이에요', 405);

  const secret = Deno.env.get('PORTONE_API_SECRET');
  if (!secret) return fail('본인인증 설정이 아직 안 됐어요. 고객센터에 알려 주세요', 503);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(token);
  const uid = u?.user?.id;
  if (!uid) return fail('다시 로그인해 주세요', 401);

  let id = '';
  try {
    id = String((await req.json()).identityVerificationId ?? '');
  } catch { /* 아래에서 거절 */ }
  if (!/^iv_[0-9a-f]{32}_[0-9a-z]{6,20}$/.test(id) || id.slice(3, 35) !== uid.replace(/-/g, '')) {
    return fail('인증 정보가 맞지 않아요. 처음부터 다시 해 주세요');
  }

  const storeId = Deno.env.get('PORTONE_STORE_ID');
  const url = `https://api.portone.io/identity-verifications/${encodeURIComponent(id)}${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`;
  const r = await fetch(url, { headers: { Authorization: `PortOne ${secret}` } });
  if (!r.ok) {
    console.error('portone', r.status, await r.text());
    return fail('인증 결과를 확인하지 못했어요. 잠시 뒤 다시 해 주세요', 502);
  }
  const v = await r.json();
  if (v.status !== 'VERIFIED' || !v.verifiedCustomer?.name) return fail('본인인증이 끝나지 않았어요. 다시 해 주세요');

  const c = v.verifiedCustomer as {
    name: string; birthDate?: string; phoneNumber?: string; operator?: string; isForeigner?: boolean; di?: string;
  };
  const isTest = v.channel?.type === 'TEST';
  if (!isTest && c.birthDate && age(c.birthDate) < 18) return fail('하루일손은 만 18세 이상부터 쓸 수 있어요');

  const diHash = c.di ? await sha256(c.di) : null;
  if (!isTest && diHash) {
    const { data: dup } = await db.from('identity_verifications').select('user_id').eq('di_hash', diHash).eq('is_test', false).neq('user_id', uid).maybeSingle();
    if (dup) return fail('이미 다른 계정으로 본인인증을 했어요. 처음 가입한 카카오 계정으로 로그인해 주세요', 409);
  }

  const { error } = await db.from('identity_verifications').upsert({
    user_id: uid,
    portone_id: id,
    name: c.name,
    birth_date: c.birthDate ?? null,
    phone: (c.phoneNumber ?? '').replace(/\D/g, ''),
    operator: c.operator ?? null,
    is_foreigner: c.isForeigner ?? null,
    di_hash: diHash,
    is_test: isTest,
    verified_at: new Date().toISOString(),
  });
  if (error) {
    console.error('save', error);
    return fail(error.code === '23505' ? '이미 쓴 인증이에요. 처음부터 다시 해 주세요' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요', 500);
  }
  return json({ ok: true, test: isTest });
});
