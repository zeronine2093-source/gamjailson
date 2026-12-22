// 같은 날 같은 시장에서 이어서 일하기 추천 (시간이 겹치지 않는 공고만)
import type { Job, Store } from './types';
import { minutesBetween } from './fees';

export const CHAIN_GAP_MAX_MIN = 180; // 앞 일이 끝나고 3시간 안에 시작하는 일

/** 같은 날 시간이 겹치나요 */
export const overlaps = (a: Pick<Job, 'date' | 'start' | 'end'>, b: Pick<Job, 'date' | 'start' | 'end'>) =>
  a.date === b.date && a.start < b.end && b.start < a.end;

export function chainCandidates<T extends { job: Job; store: Store }>(base: { job: Job; store: Store }, all: T[]): T[] {
  if (!base.store.marketId || base.job.workAddress) return [];
  return all
    .filter((v) => v.job.id !== base.job.id && v.job.date === base.job.date && v.store.marketId === base.store.marketId && !v.job.workAddress && v.job.status === 'open')
    .filter((v) => {
      const after = minutesBetween(base.job.end, v.job.start);
      const before = minutesBetween(v.job.end, base.job.start);
      return (after >= 0 && after <= CHAIN_GAP_MAX_MIN) || (before >= 0 && before <= CHAIN_GAP_MAX_MIN);
    })
    .sort((a, b) => a.job.start.localeCompare(b.job.start));
}
