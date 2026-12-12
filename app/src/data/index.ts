import type { Api } from './api';
import { createMockApi } from './mockApi';
import { supabase } from './supabase';
import { createSupabaseApi } from './supabaseApi';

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

export async function loadSession(): Promise<'none' | 'onboard' | 'ready' | 'admin'> {
  if (!supabase) return 'ready';
  // 기기에 저장된 로그인부터 확인 (네트워크가 잠깐 느려도 로그아웃된 것처럼 보이지 않게)
  const user = (await supabase.auth.getSession()).data.session?.user ?? null;
  if (!user) {
    session.guest = true;
    return 'none';
  }
  session.guest = false;
  const prof = (await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()).data as { role: 'senior' | 'owner' | 'admin' } | null;
  if (!prof) return 'onboard';
  session.role = prof.role;
  if (session.preview) return prof.role === 'admin' ? 'admin' : 'ready';
  session.seniorId = user.id;
  if (prof.role === 'admin') return 'admin';
  if (prof.role === 'owner') {
    const st = (await supabase.from('stores').select('id').eq('owner_id', user.id).limit(1).maybeSingle()).data as { id: string } | null;
    if (!st) return 'onboard';
    session.storeId = st.id;
  }
  return 'ready';
}
