// 토스 앱인토스 안에서만 쓰는 기능. 다른 빌드에서는 불러오지 않아요 (항상 __TOSS__ 로 감싼 import() 로만 써요).
import { Accuracy, Device, File, TossAuth, graniteEvent } from '@apps-in-toss/web-framework';
import { supabase } from './supabase';

const PREFILL_KEY = 'gamjailson.toss.prefill';

/** 앱 시작 때 한 번 */
export function initToss() {
  // 토스가 여는 주소(intoss://haruilson/s/jobs)를 앱 안 주소(#/s/jobs)로 바꿔요
  const { pathname, search, hash } = location;
  if (!hash && /^\/(s|o|legal|help)(\/|$)/.test(pathname)) history.replaceState(null, '', `/#${pathname}${search}`);
  // 전화·바깥 링크는 웹뷰 대신 휴대폰 전화 앱·브라우저로 열어요
  document.addEventListener('click', (ev) => {
    const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute('href') ?? '';
    if (!/^(tel:|https?:)/.test(href)) return;
    ev.preventDefault();
    Device.openURL(href).catch((e) => console.warn('openURL', e));
  });
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('toss-login', { body });
  if (!error) return data as T;
  let message = '토스 로그인을 마치지 못했어요. 잠시 뒤 다시 해 주세요';
  try {
    const b = await (error as { context?: Response }).context?.json();
    if (b?.message) message = b.message;
  } catch { /* 기본 문구 */ }
  throw new Error(message);
}

/** 토스 로그인 → 서버가 토스에 확인 → 우리 로그인으로 바꾸기 */
export async function signInWithToss() {
  if (!supabase) throw new Error('Supabase가 연결되지 않았어요');
  const { authorizationCode, referrer } = await TossAuth.login();
  const r = await call<{ tokenHash: string; name?: string; phone?: string }>({ authorizationCode, referrer });
  const { error } = await supabase.auth.verifyOtp({ token_hash: r.tokenHash, type: 'magiclink' });
  if (error) throw error;
  sessionStorage.setItem(PREFILL_KEY, JSON.stringify({ name: r.name ?? '', phone: r.phone ?? '' }));
}

/** 가입 화면에 미리 채울 이름·전화번호 (토스에서 동의한 것만) */
export function tossPrefill(): { name: string; phone: string } {
  try {
    const v = JSON.parse(sessionStorage.getItem(PREFILL_KEY) ?? '{}');
    return { name: String(v.name ?? ''), phone: String(v.phone ?? '') };
  } catch {
    return { name: '', phone: '' };
  }
}

/** 탈퇴 + 토스 로그인 연결 끊기 (서버가 같이 처리) */
export async function withdrawToss() {
  await call({ action: 'withdraw' });
  sessionStorage.removeItem(PREFILL_KEY);
}

export async function tossPosition(highAccuracy: boolean) {
  let p = await Device.getLocation.getPermission();
  if (p !== 'allowed') p = await Device.getLocation.openPermissionDialog();
  if (p !== 'allowed') throw new Error('위치 권한을 허용해 주세요. 허용하지 않아도 출근은 가게 QR로 할 수 있어요');
  const l = await Device.getLocation({ accuracy: highAccuracy ? Accuracy.High : Accuracy.Balanced });
  return { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy };
}

export async function saveFile(fileName: string, mimeType: string, base64: string) {
  if (!File.saveBase64.isSupported()) throw new Error('토스 앱을 최신 버전으로 바꾼 뒤 다시 해 주세요');
  await File.saveBase64({ fileName, mimeType, data: base64 });
}

export async function saveTextFile(fileName: string, mimeType: string, text: string) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  await saveFile(fileName, mimeType, btoa(bin));
}

/** 가게 QR 찍기 → 앱 안 출근 주소(/s/qr?c=…&k=…). 우리 QR이 아니면 오류 */
export async function scanStoreQr(): Promise<string> {
  if (!Device.openScanner.isSupported()) throw new Error('토스 앱을 최신 버전으로 바꾸면 QR을 찍을 수 있어요');
  const { value } = await Device.openScanner({ source: 'camera' });
  const path = storeQrPath(value);
  if (!path) throw new Error('가게 출근 QR이 아니에요. 가게에 붙은 QR을 다시 비춰 주세요');
  return path;
}

export function storeQrPath(value: string): string | null {
  const q = new URLSearchParams(value.split('#/s/qr?')[1] ?? '');
  const c = q.get('c');
  const k = q.get('k');
  return c && k ? `/s/qr?${new URLSearchParams({ c, k })}` : null;
}

/** 토스 위쪽 바의 뒤로 가기를 잠시 우리가 처리해요. 돌려준 함수를 부르면 원래대로 */
export const onTossBack = (fn: () => void) => graniteEvent.addEventListener('backEvent', { onEvent: fn });
