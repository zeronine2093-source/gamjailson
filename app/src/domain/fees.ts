// 이용료 규칙: 급여의 10%, 1명·1회 연결당 최대 5,000원. 10원 단위 버림.
export const FEE_RATE = 0.1;
export const FEE_CAP = 5000;

export function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

/** 급여 = 시급 × 일한 시간(분 단위, 원 단위 버림) */
export function wageFor(hourlyWage: number, minutes: number): number {
  return Math.floor((hourlyWage * minutes) / 60);
}

/** 지금은 이용료를 받지 않아요 (이용약관 제8조). 받기 시작하면 30일 전에 알리고 이 값을 바꿔요 */
export const FEE_FREE = true;

export function platformFee(wage: number): number {
  const raw = Math.floor((wage * FEE_RATE) / 10) * 10;
  return Math.min(raw, FEE_CAP);
}

export function won(n: number): string {
  return `${n.toLocaleString('ko-KR')}원`;
}

// 5인 이상 사업장 가산수당 (근로기준법 제56조): 야간(22:00~06:00) 50%, 하루 8시간 넘는 연장 50%.
// 5인 미만이면 가산 없음. DB 함수 job_pay 와 같은 계산.
export const OVERTIME_AFTER_MIN = 480;

function overlap(a: number, b: number, s: number, e: number): number {
  return Math.max(0, Math.min(b, e) - Math.max(a, s));
}

export function nightMinutes(start: string, end: string): number {
  const s = minutesBetween('00:00', start);
  const e = minutesBetween('00:00', end);
  return overlap(s, e, 0, 360) + overlap(s, e, 1320, 1440);
}

export interface PayBreakdown {
  minutes: number;
  base: number;
  night: number; // 야간 가산
  overtime: number; // 연장 가산
  total: number;
}

export function payBreakdown(hourlyWage: number, start: string, end: string, fivePlus = false): PayBreakdown {
  const m = Math.max(0, minutesBetween(start, end));
  const base = wageFor(hourlyWage, m);
  if (!fivePlus) return { minutes: m, base, night: 0, overtime: 0, total: base };
  const nightMin = nightMinutes(start, end);
  const otMin = Math.max(0, m - OVERTIME_AFTER_MIN);
  const total = Math.floor((hourlyWage * (m + 0.5 * (nightMin + otMin))) / 60);
  const night = Math.floor((hourlyWage * 0.5 * nightMin) / 60);
  return { minutes: m, base, night, overtime: total - base - night, total };
}

/** 공고 한 건 1명 급여 (가산수당 포함) */
export function jobPay(job: { hourlyWage: number; start: string; end: string; fivePlus?: boolean }): number {
  return payBreakdown(job.hourlyWage, job.start, job.end, job.fivePlus).total;
}
