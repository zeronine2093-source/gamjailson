// 내 위치: 이 기기에만 저장하고 서버로 보내지 않아요 (가까운 순 정렬에만 사용)
import type { LatLng } from '../domain/geo';

const KEY = 'gamjailson-mypos';

export function savedPosition(): LatLng | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return p && typeof p.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng } : null;
  } catch {
    return null;
  }
}

/** 지금 위치. 웹·스토어 앱은 브라우저 위치, 토스 안에서는 토스 위치 기능을 써요 */
export function locate(options?: PositionOptions): Promise<LatLng> {
  if (__TOSS__) return import('./toss').then((m) => m.tossPosition(!!options?.enableHighAccuracy));
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error('no-geo'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      fail,
      options,
    );
  });
}

export function currentPosition(highAccuracy = false): Promise<LatLng> {
  return locate({ enableHighAccuracy: highAccuracy, timeout: 10_000, maximumAge: highAccuracy ? 0 : 600_000 });
}

/** 위치를 새로 받아 이 기기에 저장 */
export async function refreshPosition(): Promise<LatLng> {
  const p = await currentPosition();
  const rounded = { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
  localStorage.setItem(KEY, JSON.stringify(rounded));
  return rounded;
}
