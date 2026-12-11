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

export function platformFee(wage: number): number {
  const raw = Math.floor((wage * FEE_RATE) / 10) * 10;
  return Math.min(raw, FEE_CAP);
}

export function won(n: number): string {
  return `${n.toLocaleString('ko-KR')}원`;
}
