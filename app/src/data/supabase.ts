import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { fetchWithLimit } from './fetchWithLimit';
import { NATIVE_LOGIN_URL, isNative } from './native';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined; // 공개용(publishable) 키. 비밀키 아님

/** 환경변수가 있으면 실제 DB, 없으면 예시 데이터로 동작 */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { global: { fetch: fetchWithLimit }, auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }) : null;

export async function signInWithKakao() {
  if (!supabase) throw new Error('Supabase가 연결되지 않았어요');
  if (isNative()) return signInWithKakaoNative();
  const redirectTo = location.origin + location.pathname; // HashRouter라 # 앞까지만
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    // 이메일은 카카오 비즈앱 심사가 있어야 받을 수 있어서, 닉네임만 요청
    options: { redirectTo, scopes: 'profile_nickname' },
  });
  if (error) throw error;
}

/** 스토어용 앱: 카카오 로그인 창을 앱 안 브라우저로 열고, com.gamjailson.app://login 으로 돌아오면 로그인 마무리 */
async function signInWithKakaoNative() {
  const { data, error } = await supabase!.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo: NATIVE_LOGIN_URL, scopes: 'profile_nickname', skipBrowserRedirect: true },
  });
  if (error) throw error;
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url: data.url });
}

/** 앱 시작 때 한 번: 로그인 창에서 돌아오는 주소를 기다려요 (웹에서는 아무것도 안 해요) */
export async function listenNativeLogin() {
  if (!supabase || !isNative()) return;
  const [{ App }, { Browser }] = await Promise.all([import('@capacitor/app'), import('@capacitor/browser')]);
  await App.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(NATIVE_LOGIN_URL)) return;
    await Browser.close().catch(() => undefined); // 안드로이드는 닫기 지원 안 함
    const code = new URL(url).searchParams.get('code');
    if (!code) throw new Error('로그인을 마치지 못했어요. 다시 해 주세요.');
    const { error } = await supabase!.auth.exchangeCodeForSession(code);
    if (error) throw error;
    location.reload(); // 로그인된 상태로 처음부터 다시 그리기
  });
}

export async function signOut() {
  await supabase?.auth.signOut();
  // 같은 휴대폰·컴퓨터를 다음 사람이 쓸 때 쓰던 내용이 보이지 않게
  for (const k of Object.keys(sessionStorage)) if (k.startsWith('gamjailson')) sessionStorage.removeItem(k);
}
