// 공고 근무지: 공고에 따로 적은 곳이 있으면 그곳, 없으면 가게
import type { Job, Store } from './types';

export interface WorkPlace {
  address: string;
  lat?: number;
  lng?: number;
  /** 가게가 아닌 현장 */
  site: boolean;
}

export function workPlace(job: Pick<Job, 'workAddress' | 'workLat' | 'workLng'>, store: Pick<Store, 'address' | 'lat' | 'lng'>): WorkPlace {
  if (job.workAddress) return { address: job.workAddress, lat: job.workLat, lng: job.workLng, site: true };
  return { address: store.address, lat: store.lat, lng: store.lng, site: false };
}

/** 현장이 자주 바뀌는 업종이면 공고 올릴 때 '다른 곳'을 먼저 골라 둬요 */
export function siteFirstCategory(category?: string): boolean {
  return !!category && /인테리어|시공|건설|공사|이사|설치/.test(category);
}

export function mapUrl(place: WorkPlace, name: string): string {
  return `https://map.naver.com/p/search/${encodeURIComponent(place.site ? place.address : `${place.address} ${name}`)}`;
}
