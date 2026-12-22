// 직거래 의심 신호 (운영자 화면용): 자주 함께 일하던 사장님-어르신 짝이
// 어느 날부터 앱에서 동시에 끊기면 표시. 자동 제재는 하지 않고, 운영자가 연락해 확인.
import type { Application, Job } from './types';

export const DROPOFF_MIN_SHIFTS = 3; // 최근 60일에 이 이상 함께 일했고
export const DROPOFF_LOOKBACK_DAYS = 60;
export const DROPOFF_QUIET_DAYS = 21; // 마지막 매칭 뒤 이만큼 조용하면

export interface DropoffSignal {
  storeId: string;
  seniorId: string;
  shifts: number;
  lastDate: string;
  quietDays: number;
  storeStillPosting: boolean; // 가게는 계속 공고를 올리는데 이 분만 안 보이면 더 의심
}

const DAY = 86_400_000;

export function detectDropoffs(apps: Application[], jobs: Job[], now = new Date()): DropoffSignal[] {
  const jobOf = new Map(jobs.map((j) => [j.id, j]));
  const pairs = new Map<string, { storeId: string; seniorId: string; dates: string[] }>();
  for (const a of apps) {
    if (a.status !== 'completed') continue;
    const j = jobOf.get(a.jobId);
    if (!j) continue;
    const key = `${j.storeId}|${a.seniorId}`;
    const p = pairs.get(key) ?? { storeId: j.storeId, seniorId: a.seniorId, dates: [] };
    p.dates.push(j.date);
    pairs.set(key, p);
  }
  const since = new Date(now.getTime() - DROPOFF_LOOKBACK_DAYS * DAY).toISOString().slice(0, 10);
  const out: DropoffSignal[] = [];
  for (const p of pairs.values()) {
    const recent = p.dates.filter((d) => d >= since);
    if (recent.length < DROPOFF_MIN_SHIFTS) continue;
    const lastDate = [...p.dates].sort()[p.dates.length - 1]!;
    const quietDays = Math.floor((now.getTime() - new Date(lastDate + 'T00:00:00').getTime()) / DAY);
    if (quietDays < DROPOFF_QUIET_DAYS) continue;
    const storeStillPosting = jobs.some((j) => j.storeId === p.storeId && j.date > lastDate);
    out.push({ storeId: p.storeId, seniorId: p.seniorId, shifts: recent.length, lastDate, quietDays, storeStillPosting });
  }
  return out.sort((a, b) => Number(b.storeStillPosting) - Number(a.storeStillPosting) || b.shifts - a.shifts);
}
