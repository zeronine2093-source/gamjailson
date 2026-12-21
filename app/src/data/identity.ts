// 휴대폰 본인인증 (포트원 V2). 지금은 포트원 "테스트 채널"로 연결해 둬요 (요금 없음, 가짜 정보).
// 정식 오픈 직전에 포트원 콘솔에서 실제 채널(다날 등)로 바꾸고 VITE_PORTONE_CHANNEL_KEY 만 바꾸면 돼요.
// 서버 쪽: supabase/functions/identity (포트원에 결과 확인 + 저장), migrations/0020 (저장 표)
// 공개해도 되는 값만 여기 있어요 (상점 아이디·채널 키). API 비밀키는 Edge Function 환경변수에만.
import { supabase } from './supabase';

const STORE_ID = import.meta.env.VITE_PORTONE_STORE_ID as string | undefined;
const CHANNEL_KEY = import.meta.env.VITE_PORTONE_CHANNEL_KEY as string | undefined;
const MOCK_KEY = 'gamjailson.identity';
export const NEXT_KEY = 'gamjailson.identity.next';

/** 포트원 값이 들어 있으면 진짜 인증 창을 띄워요. 없으면 "정식 오픈 때 열려요" 안내만 */
export const identityReady = (): boolean => !supabase || Boolean(STORE_ID && CHANNEL_KEY);

export interface IdentityStatus {
  verifiedAt: string;
  /** 포트원 테스트 채널로 한 인증 (정식 오픈 때 다시 받아요) */
  test: boolean;
}

export async function myIdentity(): Promise<IdentityStatus | null> {
  if (!supabase) {
    const at = localStorage.getItem(MOCK_KEY);
    return at ? { verifiedAt: at, test: true } : null;
  }
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  if (!uid) return null;
  const { data } = await supabase.from('identity_verifications').select('verified_at, is_test').eq('user_id', uid).maybeSingle();
  return data ? { verifiedAt: data.verified_at as string, test: Boolean(data.is_test) } : null;
}

export type IdentityResult = { ok: true; test: boolean } | { ok: false; message: string; cancelled?: boolean };

const RESULT_PARAMS = ['identityVerificationId', 'identityVerificationTxId', 'transactionType', 'code', 'message', 'pgCode', 'pgMessage'];

/**
 * 휴대폰에서는 포트원이 인증 창 대신 페이지를 옮겼다가 redirectUrl 로 돌아와요.
 * 그때 주소에 붙어 온 결과를 읽어요. 없으면 null.
 */
export function readRedirectResult(): { identityVerificationId?: string; code?: string; message?: string } | null {
  const sp = new URLSearchParams(location.search);
  const hashQuery = location.hash.includes('?') ? new URLSearchParams(location.hash.slice(location.hash.indexOf('?'))) : null;
  const get = (k: string) => sp.get(k) ?? hashQuery?.get(k) ?? undefined;
  if (!get('identityVerificationId') && !get('code')) return null;
  const out = { identityVerificationId: get('identityVerificationId'), code: get('code'), message: get('message') };
  // 주소에서 결과 지우기 (새로고침해도 다시 처리 안 되게)
  RESULT_PARAMS.forEach((k) => { sp.delete(k); hashQuery?.delete(k); });
  const search = sp.toString();
  const hashPath = location.hash.split('?')[0];
  const hq = hashQuery?.toString();
  history.replaceState(null, '', `${location.pathname}${search ? `?${search}` : ''}${hashPath}${hq ? `?${hq}` : ''}`);
  return out;
}

/** 포트원 결과 id 를 서버에서 확인하고 저장해요 */
export async function confirmIdentity(identityVerificationId: string): Promise<IdentityResult> {
  if (!supabase) return { ok: false, message: '예시 화면에서는 확인할 수 없어요' };
  const { data, error } = await supabase.functions.invoke('identity', { body: { identityVerificationId } });
  if (error) {
    let message = '인증 결과를 확인하지 못했어요. 잠시 뒤 다시 해 주세요';
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.message) message = body.message;
    } catch { /* 기본 문구 */ }
    return { ok: false, message };
  }
  return data?.ok ? { ok: true, test: Boolean(data.test) } : { ok: false, message: data?.message ?? '인증하지 못했어요' };
}

function newId(uid: string) {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
  return `iv_${uid.replace(/-/g, '')}_${rand}`;
}

/**
 * 인증 창 띄우기. PC는 창(팝업)으로 하고 결과를 바로 돌려줘요.
 * 휴대폰은 페이지가 옮겨 갔다가 #/verify 로 돌아오니, 돌아온 화면에서 readRedirectResult() 로 마무리해요.
 * (돌아올 주소에 ?next= 를 붙이면 포트원이 붙이는 결과와 섞여서, next 는 sessionStorage 에 둬요)
 */
export async function startIdentity(next: string): Promise<IdentityResult> {
  if (!supabase) {
    localStorage.setItem(MOCK_KEY, new Date().toISOString());
    return { ok: true, test: true };
  }
  if (!STORE_ID || !CHANNEL_KEY) return { ok: false, message: '본인인증은 정식 오픈 때 열려요' };
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  if (!uid) return { ok: false, message: '다시 로그인해 주세요' };

  sessionStorage.setItem(NEXT_KEY, next);
  const PortOne = (await import('@portone/browser-sdk/v2')).default;
  const res = await PortOne.requestIdentityVerification({
    storeId: STORE_ID,
    channelKey: CHANNEL_KEY,
    identityVerificationId: newId(uid),
    redirectUrl: `${location.origin}${location.pathname}#/verify`,
    bypass: { danal: { CPTITLE: '감자일손' } }, // 다날 인증 창에 보이는 서비스 이름
  });
  if (!res) return { ok: false, message: '인증 화면으로 옮겨 가는 중이에요' }; // 휴대폰: 페이지 이동
  if (res.code) {
    const cancelled = /cancel|취소/i.test(`${res.code} ${res.message ?? ''}`);
    return { ok: false, cancelled, message: cancelled ? '인증을 취소했어요' : (res.message ?? '인증하지 못했어요') };
  }
  return confirmIdentity(res.identityVerificationId);
}
