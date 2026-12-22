// 공고 올리기 전에 막아야 하는 입력 (화면용. 서버도 최저임금 등은 다시 확인해요)
import { minutesBetween, won } from './fees';
import { startOf } from './cancel';
import { MIN_HOURLY_WAGE } from './wage';

export const MAX_HEADCOUNT = 10;
/** 이보다 높으면 0을 하나 더 적은 실수일 가능성이 커요 */
export const WAGE_TYPO = 100_000;

export function postErrors(d: { dates: string[]; start: string; end: string; headcount: number; wage: number }, now = new Date()): string[] {
  const out: string[] = [];
  const min = minutesBetween(d.start || '00:00', d.end || '00:00');
  if (!d.start || !d.end) out.push('시작 시간과 끝나는 시간을 골라 주세요.');
  else if (min <= 0) out.push('끝나는 시간이 시작보다 늦어야 해요. 밤 12시를 넘기는 일은 날짜를 나눠서 올려 주세요.');
  else if (min < 30) out.push('30분 이상 일하는 공고만 올릴 수 있어요.');
  if (d.dates.some((x) => !x)) out.push('일하는 날짜를 골라 주세요.');
  if (d.start && d.dates.some((x) => x && startOf(x, d.start) <= now)) out.push('이미 지난 시간이에요. 날짜나 시작 시간을 바꿔 주세요.');
  if (!(d.wage >= MIN_HOURLY_WAGE)) out.push(`시급은 최저임금(${won(MIN_HOURLY_WAGE)}) 이상이어야 해요.`);
  else if (d.wage > WAGE_TYPO) out.push(`시급이 ${won(d.wage)}이 맞나요? 0을 하나 더 적었는지 확인해 주세요. (최대 ${won(WAGE_TYPO)})`);
  if (!Number.isInteger(d.headcount) || d.headcount < 1 || d.headcount > MAX_HEADCOUNT) out.push(`인원은 1명부터 ${MAX_HEADCOUNT}명까지 적을 수 있어요.`);
  return out;
}
