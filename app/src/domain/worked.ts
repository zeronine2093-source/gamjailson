import { startOf } from './cancel';

/** 공고 시간보다 이만큼 넘게 짧게 일했으면 화면에서 알려 줘요 */
export const SHORT_NOTICE_MIN = 10;

/**
 * 늦은 출근 + 이른 퇴근을 더한 분. 급여는 공고 시간대로 계산하니, 크게 다르면 두 분이 알 수 있게 보여 줘요.
 * 출퇴근 기록이 없으면 0.
 */
export function shortMinutes(job: { date: string; start: string; end: string }, checkIn?: string, checkOut?: string): number {
  if (!checkIn || !checkOut) return 0;
  const start = startOf(job.date, job.start).getTime();
  let end = startOf(job.date, job.end).getTime();
  if (end <= start) end += 86_400_000; // 자정을 넘는 근무
  const late = Math.max(0, new Date(checkIn).getTime() - start);
  const early = Math.max(0, end - new Date(checkOut).getTime());
  return Math.min(Math.round((late + early) / 60_000), Math.round((end - start) / 60_000));
}
