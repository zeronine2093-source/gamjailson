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

type Found = LatLng & { /** 오차 (m) */ accuracy?: number };
const read = (o: PositionOptions) => new Promise<Found>((ok, fail) => {
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }), fail, o);
});
const korean = (e: GeolocationPositionError): never => {
  throw new Error(e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 위치를 켜 주세요.' : '위치를 찾지 못했어요. 문 쪽으로 가서 다시 눌러 주세요.');
};

/** 지금 위치. 웹·스토어 앱은 브라우저 위치, 토스 안에서는 토스 위치 기능을 써요. 실패하면 한국어 이유를 돌려줘요 */
export async function locate(options?: PositionOptions): Promise<Found> {
  if (__TOSS__) return (await import('./toss')).tossPosition(!!options?.enableHighAccuracy);
  if (!navigator.geolocation) throw new Error('여기서는 위치를 찾을 수 없어요.');
  return read({ timeout: 10_000, ...options }).catch(korean);
}

/** 출근용: 지하상가·시장 안에서는 정밀 위치(GPS)가 안 잡힐 때가 많아서, 와이파이·기지국 위치로 한 번 더 찾아요 */
export async function locateForCheckIn(): Promise<Found> {
  if (__TOSS__ || !navigator.geolocation) return locate({ enableHighAccuracy: true });
  return read({ timeout: 10_000, enableHighAccuracy: true }).catch((e: GeolocationPositionError) => (e.code === 1 ? korean(e) : locate({ maximumAge: 60_000 })));
}

/** 이보다 오차가 크면 가게 위치로 저장하지 않아요. 엉뚱한 곳이 저장되면 아무도 출근할 수 없어요 (출근 반경 200m) */
export const MAX_SAVE_ERROR_M = 150;

/** 가게·현장 위치 저장용: 컴퓨터처럼 위치가 부정확한 기기는 저장하지 않고 알려 줘요 */
export async function locateToSave(): Promise<LatLng> {
  const p = await locate({ enableHighAccuracy: true });
  if ((p.accuracy ?? 0) > MAX_SAVE_ERROR_M) throw new Error('위치가 정확하지 않아서 저장하지 않았어요. 가게에서 휴대폰으로 다시 눌러 주세요.');
  return { lat: p.lat, lng: p.lng };
}

export function currentPosition(highAccuracy = false): Promise<LatLng> {
  return locate({ enableHighAccuracy: highAccuracy, maximumAge: highAccuracy ? 0 : 600_000 });
}

/** 위치를 새로 받아 이 기기에 저장 */
export async function refreshPosition(): Promise<LatLng> {
  const p = await currentPosition();
  const rounded = { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
  localStorage.setItem(KEY, JSON.stringify(rounded));
  return rounded;
}
