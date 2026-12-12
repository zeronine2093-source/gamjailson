// 매주 반복 공고·여러 날 예약 (DB ensure_series_jobs 와 같은 규칙: 앞으로 4주치)
export const SERIES_HORIZON_DAYS = 28;
export const WEEKDAY_LABEL = ['월', '화', '수', '목', '금', '토', '일'];

const iso = (d: Date) => d.toISOString().slice(0, 10);
function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
/** 1=월 … 7=일 */
export function isoWeekday(date: string): number {
  const w = new Date(`${date}T00:00:00Z`).getUTCDay();
  return w === 0 ? 7 : w;
}

/** from 부터 until(포함)까지, 최대 horizon일 안에서 해당 요일 날짜들 */
export function seriesDates(weekdays: number[], from: string, until: string, horizon = SERIES_HORIZON_DAYS): string[] {
  const out: string[] = [];
  for (let i = 0; i < horizon; i++) {
    const d = addDays(from, i);
    if (d > until) break;
    if (weekdays.includes(isoWeekday(d))) out.push(d);
  }
  return out;
}

export function weekdaysLabel(weekdays: number[]): string {
  return [...weekdays].sort().map((w) => WEEKDAY_LABEL[w - 1]).join('·');
}

export { addDays };
