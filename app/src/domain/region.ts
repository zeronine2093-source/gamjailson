// 공고가 어느 지역인지 (서울·대구). 주소는 사장님이 직접 적어서, 시 이름이 없으면 구 이름과 시장으로 짐작해요
import { MARKETS } from './markets';
import { REGIONS } from './options';

export type City = '서울' | '대구';
export const CITIES: City[] = ['서울', '대구'];

export function cityOf(address: string, marketId?: string | null): City | undefined {
  const named = CITIES.find((c) => address.trim().startsWith(c));
  if (named) return named;
  const market = MARKETS.find((m) => m.id === marketId)?.city;
  if (market) return market;
  // '중구'처럼 두 도시에 다 있는 이름은 알 수 없어요
  const first = address.trim().split(/\s+/)[0];
  const hits = CITIES.filter((c) => REGIONS[c].includes(first));
  return hits.length === 1 ? hits[0] : undefined;
}

/** 고른 지역의 공고인지. 지역을 알 수 없는 공고는 빠뜨리지 않게 어디서나 보여요 */
export function inCity(want: City | 'all', address: string, marketId?: string | null): boolean {
  if (want === 'all') return true;
  const c = cityOf(address, marketId);
  return !c || c === want;
}
