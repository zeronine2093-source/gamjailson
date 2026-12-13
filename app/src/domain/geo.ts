/** 출근 버튼 확인 거리 (사용자 결정 2026-12-13: 200m 유지) */
export const CHECKIN_RADIUS_M = 200;

export interface LatLng { lat: number; lng: number }

/** 두 좌표 사이 거리(m), 하버사인 공식 */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 목록에 보일 거리: 1km 안은 걸어서 몇 분(분당 67m), 그 밖은 km */
export function distanceLabel(m: number): string {
  if (m < 1000) return `걸어서 ${Math.max(1, Math.round(m / 67))}분`;
  return `${m < 10_000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)}km`;
}

/** 가까운 순 정렬. 위치를 모르는 공고는 뒤로, 같은 거리면 원래 순서 유지 */
export function sortByDistance<T>(items: T[], me: LatLng | null, at: (t: T) => Partial<LatLng>): T[] {
  if (!me) return items;
  const d = (t: T) => {
    const p = at(t);
    return p.lat != null && p.lng != null ? distanceMeters(me, { lat: p.lat, lng: p.lng }) : Infinity;
  };
  return items.map((t, i) => ({ t, i, d: d(t) })).sort((a, b) => a.d - b.d || a.i - b.i).map((x) => x.t);
}
