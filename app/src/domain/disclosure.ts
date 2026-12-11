// 사장님 요금제에 따라 지원자 기록을 얼마나 보여 줄지 정해요.
// 이 함수는 서버(나중에 Supabase Edge Function / DB 함수)에서도 똑같이 돌려야 해요.
// 화면에서만 가리면 개발자 도구로 볼 수 있으니까, API가 처음부터 잘라서 보냅니다.
//
// 어떤 등급이든: 연락처는 사장님이 확정한 뒤에만 공개.
import type { RatingSummary, SeniorRecord } from './reputation';

export type OwnerPlan = 'basic' | 'plus';

export const PLAN_LABEL: Record<OwnerPlan, string> = {
  basic: '기본 (건당 이용료)',
  plus: '플러스 (월 구독)',
};

/** 등급별 공개 항목. 기능 범위 보드의 표와 같은 내용이에요. */
export const DISCLOSURE: { item: string; basic: boolean; plus: boolean }[] = [
  { item: '이름(가운데 가림)·나이대·경험 한 줄', basic: true, plus: true },
  { item: '감자일손에서 일한 횟수', basic: true, plus: true },
  { item: '"좋았어요" 비율 (3건 이상일 때)', basic: true, plus: true },
  { item: '출근율·노쇼 횟수', basic: false, plus: true },
  { item: '지각 횟수', basic: false, plus: true },
  { item: '업무별 평가 (주방 보조, 설거지 …)', basic: false, plus: true },
  { item: '단골 가게 수', basic: false, plus: true },
];

export interface DisclosedRecord {
  plan: OwnerPlan;
  worked: number;
  goodPercent?: number;
  // plus 전용
  attendancePercent?: number;
  noShow?: number;
  late?: number;
  byTask?: { task: string; goodPercent?: number; count: number }[];
  regularStores?: number;
}

const pct = (r: RatingSummary) => r.goodPercent;

export function disclose(r: SeniorRecord, plan: OwnerPlan): DisclosedRecord {
  const base: DisclosedRecord = { plan, worked: r.worked, goodPercent: pct(r.rating) };
  if (plan === 'basic') return base;
  return {
    ...base,
    attendancePercent: r.attendancePercent,
    noShow: r.noShow,
    late: r.late,
    byTask: r.byTask.map((t) => ({ task: t.task, goodPercent: pct(t.rating), count: t.rating.count })),
    regularStores: r.regularStores,
  };
}

/** 지원자 카드의 기록 줄들 */
export function recordLines(d: DisclosedRecord): string[] {
  if (d.worked === 0 && !d.noShow) return ['처음 이용하시는 분'];
  const first = [`${d.worked}번 일했어요`, d.goodPercent !== undefined ? `"좋았어요" ${d.goodPercent}%` : '평가 모으는 중'].join(' · ');
  if (d.plan === 'basic') return [first];
  const lines = [first];
  const att = [d.attendancePercent !== undefined ? `출근율 ${d.attendancePercent}%` : null, d.noShow ? `노쇼 ${d.noShow}번` : '노쇼 없음', d.late ? `지각 ${d.late}번` : '지각 없음'];
  lines.push(att.filter(Boolean).join(' · '));
  const tasks = (d.byTask ?? []).filter((t) => t.goodPercent !== undefined).map((t) => `${t.task} ${t.goodPercent}%`);
  if (tasks.length) lines.push(`업무별: ${tasks.join(', ')}`);
  if (d.regularStores) lines.push(`단골 가게 ${d.regularStores}곳`);
  return lines;
}
