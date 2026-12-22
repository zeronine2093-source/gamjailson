// 날짜는 항상 한국 시간 기준이에요. toISOString()은 UTC라 오전 9시 전에는 어제가 나와요.
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

/** 한국 날짜 YYYY-MM-DD */
export function kstDate(d: Date = new Date()): string {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** 한국 시각. 휴대폰 시간대가 달라도 같은 시각으로 보여요 */
export const kstTime = (d: Date | string, opt: Intl.DateTimeFormatOptions = { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) =>
  new Date(d).toLocaleString('ko-KR', { ...opt, timeZone: 'Asia/Seoul' });

/** 한국 시각 HH:MM */
export const kstClock = (d: Date | string) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' });

/** 한국 기준 이번 달 YYYY-MM */
export const kstMonth = (d: Date = new Date()) => kstDate(d).slice(0, 7);
