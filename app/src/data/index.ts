import type { Api } from './api';
import { createMockApi } from './mockApi';
import { supabase } from './supabase';
import { createSupabaseApi } from './supabaseApi';
import { TERMS_VERSION } from '../legal/docs';

export const live = !!supabase;

/** VITE_SUPABASE_URL 이 있으면 실제 DB, 없으면 예시 데이터 */
const realApi: Api | null = supabase ? createSupabaseApi(supabase) : null;
let mock: Api | null = null;
const mockApi = () => (mock ??= createMockApi());

/** 화면이 쓰는 데이터 창구. 관리자 미리보기 중엔 예시 데이터로 바뀌어요. */
export let api: Api = realApi ?? mockApi();

/**
 * 지금 로그인한 사람. 예시 데이터 모드에선 고정값,
 * 실제 모드에선 로그인 후 loadSession() 이 채움.
 */
export const session = {
  seniorId: live ? '' : 'sen-1',
  storeId: live ? '' : 'store-1',
  role: (live ? null : 'senior') as 'senior' | 'owner' | 'admin' | null,
  /** 관리자가 예시 데이터로 화면을 둘러보는 중 */
  preview: false,
  /** 로그인 안 하고 둘러보는 손님 */
  guest: live,
  /** 가입을 끝까지 마쳤어요. 뒤로 가기로 가입 화면에 다시 들어가지 않게 해요 */
  joined: false,
};

const NEXT_KEY = 'gamjailson-next';

/** 손님이면 하려던 화면을 기억하고 true. 로그인·가입 뒤 그 화면으로 돌아가요. */
export function needsLogin(next: string): boolean {
  if (!session.guest) return false;
  localStorage.setItem(NEXT_KEY, next);
  return true;
}

/** 로그인·가입 뒤 돌아갈 화면 (한 번 꺼내면 지워져요) */
export function takeNext(): string | null {
  const v = localStorage.getItem(NEXT_KEY);
  localStorage.removeItem(NEXT_KEY);
  return v;
}

export function rememberNext(next: string) {
  localStorage.setItem(NEXT_KEY, next);
}

export function peekNext(): string | null {
  return localStorage.getItem(NEXT_KEY);
}

/** 관리자: 일하는 분/사장님 화면을 예시 데이터로 미리보기 */
export function startPreview() {
  api = mockApi();
  session.preview = true;
  session.seniorId = 'sen-1';
  session.storeId = 'store-1';
}

export function stopPreview(adminId: string) {
  if (realApi) api = realApi;
  session.preview = false;
  session.seniorId = adminId;
  session.storeId = '';
}

export async function loadSession(): Promise<'none' | 'onboard' | 'consent' | 'ready' | 'admin'> {
  if (!supabase) return 'ready';
  // 기기에 저장된 로그인부터 확인 (네트워크가 잠깐 느려도 로그아웃된 것처럼 보이지 않게)
  let user = (await supabase.auth.getSession()).data.session?.user ?? null;
  // 토스 앱에서 연결을 끊으면 서버가 로그인을 끊어요. 기기에 남은 로그인도 바로 지우게 서버에 한 번 확인해요
  if (__TOSS__ && user) {
    const { error } = await supabase.auth.getUser();
    if (error) {
      if (error.name !== 'AuthSessionMissingError' && error.status !== 401 && error.status !== 403) throw error;
      await supabase.auth.signOut({ scope: 'local' });
      for (const k of Object.keys(localStorage)) if (k.startsWith('gamjailson')) localStorage.removeItem(k);
      user = null;
    }
  }
  if (!user) {
    session.guest = true;
    return 'none';
  }
  session.guest = false;
  // 못 읽은 것과 '가입 안 함'은 달라요: 오류면 가입 화면으로 보내지 않고 다시 시도하게 해요
  const profRes = await supabase.from('profiles').select('role, terms_version').eq('id', user.id).maybeSingle();
  if (profRes.error) throw profRes.error;
  const prof = profRes.data as { role: 'senior' | 'owner' | 'admin'; terms_version: string | null } | null;
  if (!prof) return 'onboard';
  session.role = prof.role;
  if (session.preview) return prof.role === 'admin' ? 'admin' : 'ready';
  session.seniorId = user.id;
  if (prof.role === 'admin') return 'admin';
  if (prof.role === 'owner') {
    const stRes = await supabase.from('stores').select('id').eq('owner_id', user.id).limit(1).maybeSingle();
    if (stRes.error) throw stRes.error;
    const st = stRes.data as { id: string } | null;
    if (!st) return 'onboard';
    session.storeId = st.id;
  } else {
    // 이름까지만 저장되고 끊긴 분은 가입을 이어서 마치게 해요 (안 그러면 신청할 때 막혀요)
    const snRes = await supabase.from('seniors').select('id').eq('id', user.id).maybeSingle();
    if (snRes.error) throw snRes.error;
    if (!snRes.data) return 'onboard';
  }
  session.joined = true;
  // 약관이 새로 나왔거나 약관 도입 전에 가입한 분은 한 번 동의받아요
  if (prof.terms_version !== TERMS_VERSION) return 'consent';
  return 'ready';
}

/** 약관 다시 동의 (약관 도입 전 가입자, 약관 개정 때) */
export async function agreeTerms() {
  if (!supabase || session.preview) return;
  const uid = (await supabase.auth.getUser()).data.user!.id;
  const { error } = await supabase.from('profiles').update({ terms_version: TERMS_VERSION, location_agreed_at: new Date().toISOString() }).eq('id', uid);
  if (error) throw error;
}

/** 회원 탈퇴: 서버가 연락처를 지우고 로그인 계정을 없애요. 근로 기록은 법정 기간 보관 */
export async function withdrawAccount() {
  if (!supabase) return;
  if (__TOSS__) await (await import('./toss')).withdrawToss();
  else {
    const { error } = await supabase.rpc('withdraw_account');
    if (error) throw error;
  }
  await supabase.auth.signOut({ scope: 'local' });
  for (const k of Object.keys(localStorage)) if (k.startsWith('gamjailson')) localStorage.removeItem(k);
}
