import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined; // 공개용(publishable) 키. 비밀키 아님

/** 환경변수가 있으면 실제 DB, 없으면 예시 데이터로 동작 */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }) : null;

export async function signInWithKakao() {
  if (!supabase) throw new Error('Supabase가 연결되지 않았어요');
  const redirectTo = location.origin + location.pathname; // HashRouter라 # 앞까지만
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    // 이메일은 카카오 비즈앱 심사가 있어야 받을 수 있어서, 닉네임만 요청
    options: { redirectTo, scopes: 'profile_nickname' },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
