import type { Api } from './api';
import { createMockApi } from './mockApi';
import { supabase } from './supabase';
import { createSupabaseApi } from './supabaseApi';

export const live = !!supabase;

/** VITE_SUPABASE_URL 이 있으면 실제 DB, 없으면 예시 데이터 */
export const api: Api = supabase ? createSupabaseApi(supabase) : createMockApi();

/**
 * 지금 로그인한 사람. 예시 데이터 모드에선 고정값,
 * 실제 모드에선 로그인 후 loadSession() 이 채움.
 */
export const session = {
  seniorId: live ? '' : 'sen-1',
  storeId: live ? '' : 'store-1',
  role: (live ? null : 'senior') as 'senior' | 'owner' | null,
};

export async function loadSession(): Promise<'none' | 'onboard' | 'ready'> {
  if (!supabase) return 'ready';
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return 'none';
  const prof = (await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()).data as { role: 'senior' | 'owner' } | null;
  if (!prof) return 'onboard';
  session.role = prof.role;
  session.seniorId = user.id;
  if (prof.role === 'owner') {
    const st = (await supabase.from('stores').select('id').eq('owner_id', user.id).limit(1).maybeSingle()).data as { id: string } | null;
    if (!st) return 'onboard';
    session.storeId = st.id;
  }
  return 'ready';
}
