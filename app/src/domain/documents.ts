// 사장님 서류 대행 (MVP)
// 1) 일일 근로계약서: 확정되면 자동으로 만들어지고, 어르신이 출근 전에 앱에서 동의
//    (근로기준법상 일용직도 근로조건을 서면으로 주어야 해요)
// 2) 일용근로소득 원천징수 계산 + 월별 지급명세서 자료 (홈택스 제출용 정리)
// 세법 수치는 2026년 기준. 해마다 확인 필요. 세무사 검토 전 참고용.
import { jobPay, minutesBetween } from './fees';
import type { ContractSnapshot, Job, SeniorProfile, Store } from './types';

export const DAILY_DEDUCTION = 150_000; // 일 15만 원 근로소득공제
export const DAILY_TAX_RATE = 0.06;
export const DAILY_TAX_CREDIT = 0.55; // 근로소득세액공제 55%
export const PETTY_TAX_LIMIT = 1_000; // 소액부징수: 1,000원 미만이면 안 뗌

export interface Withholding {
  incomeTax: number;
  localTax: number;
  net: number;
}

export function dailyWithholding(dailyWage: number): Withholding {
  // 정수로 계산 (6% × 45% = 270/10000) 해서 소수점 오차를 피함
  let incomeTax = Math.floor((Math.max(0, dailyWage - DAILY_DEDUCTION) * Math.round(DAILY_TAX_RATE * 100) * Math.round((1 - DAILY_TAX_CREDIT) * 100)) / 10_000);
  if (incomeTax < PETTY_TAX_LIMIT) incomeTax = 0;
  const localTax = Math.floor(incomeTax * 0.1);
  return { incomeTax, localTax, net: dailyWage - incomeTax - localTax };
}

export interface DailyContract {
  title: string;
  rows: [string, string][];
  clauses: string[];
}

/** 법정 휴게: 4시간 이상 30분, 8시간 이상 1시간 */
export const breakMinutes = (minutes: number) => (minutes >= 480 ? 60 : minutes >= 240 ? 30 : 0);

type ContractJob = Pick<Job, 'task' | 'date' | 'start' | 'end' | 'hourlyWage' | 'fivePlus' | 'workAddress'>;

export function snapshotOf(job: ContractJob, store: Pick<Store, 'name' | 'address'>, worker: string): ContractSnapshot {
  return { store: store.name, address: store.address, worker, task: job.task, date: job.date, start: job.start, end: job.end, wage: job.hourlyWage, fivePlus: !!job.fivePlus, workAddress: job.workAddress };
}

/** 동의한 그때의 내용으로 만든 계약서 */
export function contractFrom(c: ContractSnapshot): DailyContract {
  return dailyContract({ task: c.task, date: c.date, start: c.start, end: c.end, hourlyWage: c.wage, fivePlus: c.fivePlus, workAddress: c.workAddress ?? undefined }, { name: c.store, address: c.address }, { name: c.worker });
}

export function dailyContract(job: ContractJob, store: Pick<Store, 'name' | 'address'>, senior: Pick<SeniorProfile, 'name'>): DailyContract {
  const min = minutesBetween(job.start, job.end);
  const wage = jobPay(job);
  const breakMin = breakMinutes(min);
  return {
    title: '일용 근로계약서',
    rows: [
      ['사업주', `${store.name} (${store.address})`],
      ['근로자', senior.name],
      ['근무일', job.date],
      ['근무 시간', `${job.start} ~ ${job.end}${breakMin ? ` (휴게 ${breakMin}분 포함, 휴게 시간도 임금에 포함)` : ''}`],
      ['하는 일', job.task],
      ['일하는 곳', (job.workAddress || store.address)],
      ['임금', `시급 ${job.hourlyWage.toLocaleString('ko-KR')}원, 이날 합계 ${wage.toLocaleString('ko-KR')}원${job.fivePlus ? ' (5인 이상 사업장: 야간·연장 50% 가산 포함)' : ''}`],
      ['지급', '근무 당일, 근로자 본인 계좌로 전액'],
    ],
    clauses: [
      '이 계약은 위 근무일 하루 동안의 일용 근로계약입니다.',
      '사업주는 안전한 작업 환경과 필요한 보호구를 제공합니다.',
      '정하지 않은 사항은 근로기준법에 따릅니다.',
      '이 계약서는 하루일손 앱에 보관되며, 사업주와 근로자 모두 언제든 다시 볼 수 있습니다.',
    ],
  };
}

export interface StatementRow {
  seniorName: string;
  workDays: number;
  totalWage: number;
  incomeTax: number;
  localTax: number;
}

/** 월별 일용근로소득 지급명세서 자료. shifts = 그달 완료된 근무 (날짜별 일급) */
export function monthlyStatement(shifts: { seniorId: string; seniorName: string; dailyWage: number }[]): StatementRow[] {
  const by = new Map<string, StatementRow>();
  for (const s of shifts) {
    const w = dailyWithholding(s.dailyWage);
    const r = by.get(s.seniorId) ?? { seniorName: s.seniorName, workDays: 0, totalWage: 0, incomeTax: 0, localTax: 0 };
    r.workDays += 1;
    r.totalWage += s.dailyWage;
    r.incomeTax += w.incomeTax;
    r.localTax += w.localTax;
    by.set(s.seniorId, r);
  }
  return [...by.values()];
}

/** 엑셀이 수식으로 실행하지 않게, 쉼표가 칸을 밀지 않게 */
const csvText = (s: string) => {
  const safe = /^[=+@\-\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function statementCsv(month: string, rows: StatementRow[]): string {
  const head = '귀속월,성명,근무일수,지급총액,소득세,지방소득세';
  return [head, ...rows.map((r) => [month, csvText(r.seniorName), r.workDays, r.totalWage, r.incomeTax, r.localTax].join(','))].join('\n');
}
