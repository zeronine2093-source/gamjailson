// 휴대폰 알림(웹 푸시). 무료: 브라우저 회사(구글·애플·모질라)의 푸시 서버를 써요.
// 서버 쪽: supabase/functions/push (보내기), migrations/0017 (알림 만들기·5분마다 리마인더)
import { supabase } from './supabase';
import { isNative } from './native';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/push`;

export type PushSupport =
  | 'ok'
  | 'ios-install' // 아이폰: 홈 화면에 추가한 앱에서만 돼요 (iOS 16.4 이상)
  | 'inapp' // 카카오톡 등 앱 안 브라우저
  | 'unsupported'
  | 'preview' // 예시 데이터 모드
  | 'native'; // 스토어용 앱: 앱 알림(FCM·APNs)은 다음 단계

export type PushState = 'on' | 'off' | 'denied';

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (!supabase) return 'preview';
  if (isNative() || __TOSS__) return 'native'; // 토스 알림(스마트 발송)도 다음 단계
  if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent)) return 'inapp';
  if (isIos() && !standalone()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

async function registration() {
  return navigator.serviceWorker.register('./sw.js', { scope: './' });
}

export async function pushState(): Promise<PushState> {
  if (pushSupport() !== 'ok') return 'off';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('./');
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

const b64ToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function save(sub: PushSubscription) {
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase!.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
}

/** 휴대폰 알림 켜기: 권한 묻기 → 구독 → 서버에 저장 */
export async function enablePush(): Promise<PushState> {
  if (pushSupport() !== 'ok') return 'off';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const res = await fetch(FN_URL);
    if (!res.ok) throw new Error('휴대폰 알림 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요');
    const { publicKey } = (await res.json()) as { publicKey: string };
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  }
  await save(sub);
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration('./');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase?.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
  return 'off';
}

/** 시험 알림: 나에게만 하나 보내요 (1분에 한 번). 예시 화면에서도 실제 서버로 보내요 */
export async function sendTestPush(): Promise<boolean> {
  const { data, error } = await supabase!.rpc('send_test_notification');
  if (error) throw error;
  return !!data;
}

/** 로그인할 때마다: 이 휴대폰에 켜 둔 알림을 지금 계정으로 다시 연결해요 (계정 바꿔 로그인 대비) */
export async function syncPush() {
  try {
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration('./');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await save(sub);
  } catch {
    /* 알림 연결 실패해도 앱은 그대로 써요 */
  }
}
