// 취소·노쇼 규칙. 서버(supabase/migrations/0019_cancel_report.sql)도 같은 숫자를 써요.
//
// 일하는 분
//  - 확정 전 신청 취소: 언제든 괜찮아요 (기록 없음)
//  - 확정 후 근무 24시간 전까지: 기록 없이 취소
//  - 24시간 ~ 3시간 전: '늦은 취소'
//  - 3시간 안 취소, 연락 없이 안 옴(사장님이 시작 30분 뒤 '안 왔어요'): '노쇼'
//  - 30일 안에 노쇼 2번이면 7일 동안 신청을 못 해요. 늦은 취소 3번 = 노쇼 1번.
//    3번 넘으면 운영자가 살펴봐요. 사정이 있었으면 신고·문의로 알려 주면 운영자가 기록을 지울 수 있어요.
//  - 사장님이 조건을 바꿔서 못 하는 건 기록 없이 취소돼요.
// 사장님
//  - 확정 취소가 근무 24시간 안이면 가게 기록에 '사장님 늦은 취소'로 남고, 일하는 분들에게 보여요.
//  - 3시간 안 취소는 일당 일부 보상을 안내해요 (법적 의무 여부는 노무사 확인 필요).

export const FREE_CANCEL_HOURS = 24;
export const LATE_CANCEL_HOURS = 3;
export const NO_SHOW_AFTER_MIN = 30;
export const STRIKE_WINDOW_DAYS = 30;
export const STRIKES_TO_BLOCK = 2;
export const BLOCK_DAYS = 7;
export const LATE_CANCELS_PER_STRIKE = 3;
export const STRIKES_TO_REVIEW = 3;
/** 사장님 늦은 취소를 일하는 분들에게 보여 주는 기간 */
export const OWNER_CANCEL_SHOW_DAYS = 90;

export type CancelKind = 'free' | 'late' | 'very_late';

/** 근무 시작 시각 (한국 시간 기준 YYYY-MM-DD, HH:MM) */
export function startOf(date: string, start: string): Date {
  return new Date(`${date}T${start}:00+09:00`);
}

/** 지금 취소하면 어떻게 기록되나요 */
export function cancelKind(startsAt: Date, now: Date = new Date()): CancelKind {
  const hours = (startsAt.getTime() - now.getTime()) / 3_600_000;
  if (hours >= FREE_CANCEL_HOURS) return 'free';
  if (hours >= LATE_CANCEL_HOURS) return 'late';
  return 'very_late';
}

/** 사장님이 '안 왔어요'를 누를 수 있나요 (시작 30분 뒤부터) */
export function canMarkNoShow(startsAt: Date, now: Date = new Date()): boolean {
  return now.getTime() >= startsAt.getTime() + NO_SHOW_AFTER_MIN * 60_000;
}

export interface StrikeEvent {
  /** no_show: 연락 없이 안 옴, very_late: 3시간 안 취소, late: 늦은 취소 */
  kind: 'no_show' | 'very_late' | 'late';
  at: Date;
  /** 운영자가 사정을 인정해서 지운 기록 */
  excused?: boolean;
}

export interface Penalty {
  /** 최근 30일 경고 수 (노쇼 + 늦은 취소 3번마다 1) */
  strikes: number;
  noShows: number;
  lateCancels: number;
  /** 이때까지 신청을 못 해요 */
  blockedUntil?: Date;
  /** 운영자가 살펴볼 대상 */
  review: boolean;
}

export function penalty(events: StrikeEvent[], now: Date = new Date()): Penalty {
  const since = now.getTime() - STRIKE_WINDOW_DAYS * 86_400_000;
  const recent = events.filter((e) => !e.excused && e.at.getTime() >= since && e.at.getTime() <= now.getTime());
  const noShows = recent.filter((e) => e.kind !== 'late').length;
  const lateCancels = recent.filter((e) => e.kind === 'late').length;
  const strikes = noShows + Math.floor(lateCancels / LATE_CANCELS_PER_STRIKE);
  let blockedUntil: Date | undefined;
  if (strikes >= STRIKES_TO_BLOCK) {
    const last = Math.max(...recent.map((e) => e.at.getTime()));
    const until = new Date(last + BLOCK_DAYS * 86_400_000);
    if (until > now) blockedUntil = until;
  }
  return { strikes, noShows, lateCancels, blockedUntil, review: strikes >= STRIKES_TO_REVIEW };
}

/** 서버가 알려 주는 내 경고 상태 */
export interface PenaltyView {
  strikes: number;
  noShows: number;
  lateCancels: number;
  /** ISO. 이때까지 신청 못 해요 */
  blockedUntil?: string;
  /** ISO. 운영자가 멈춘 계정 */
  suspendedUntil?: string;
}

/** 일하는 분께 보여 줄 안내 문장 */
export const CANCEL_COPY: Record<CancelKind, { title: string; body: string }> = {
  free: { title: '기록 없이 취소돼요', body: '근무 24시간 전이라 기록이 남지 않아요. 사장님께 바로 알려 드려요.' },
  late: { title: "'늦은 취소'로 기록돼요", body: '근무 24시간 안이라 늦은 취소로 남아요. 30일 안에 3번이면 노쇼 1번으로 쳐요.' },
  very_late: { title: "'노쇼'로 기록돼요", body: '근무 3시간 안이라 노쇼로 남아요. 30일 안에 노쇼 2번이면 7일 동안 신청을 못 해요. 아프거나 사고가 났다면 고객센터에 사정을 알려 주세요.' },
};

/** 사장님이 확정을 취소할 때 안내 */
export const OWNER_CANCEL_COPY: Record<CancelKind, string> = {
  free: '근무 24시간 전이라 기록이 남지 않아요. 일하는 분께 바로 알려 드려요.',
  late: "근무 24시간 안이라 가게 기록에 '사장님 늦은 취소'로 남고, 일하는 분들에게 보여요.",
  very_late: "근무 3시간 안 취소예요. 가게 기록에 '사장님 늦은 취소'로 남아요. 이미 준비하고 나오셨을 수 있으니 일당 일부를 보상해 드리길 권해요.",
};

/** 운영 규칙 요약 (고객센터 화면) */
export const RULES_SENIOR = [
  '확정되기 전에는 언제든 신청을 취소할 수 있어요.',
  '확정된 뒤라도 근무 24시간 전까지는 기록 없이 취소돼요.',
  "24시간~3시간 전 취소는 '늦은 취소', 3시간 안 취소나 연락 없이 안 오면 '노쇼'예요.",
  '30일 안에 노쇼 2번이면 7일 동안 신청을 못 해요. 늦은 취소 3번은 노쇼 1번으로 쳐요.',
  '사장님이 조건을 바꿔서 못 하는 건 기록이 남지 않아요.',
  '아프거나 사고가 났다면 고객센터에 사정을 알려 주세요. 확인되면 기록을 지워 드려요.',
];
export const RULES_OWNER = [
  "근무 24시간 안에 확정을 취소하면 가게 기록에 '사장님 늦은 취소'로 남고 일하는 분들에게 보여요.",
  '3시간 안에 취소하거나 현장에 일이 없었다면 일당 일부를 보상해 드리길 권해요.',
  "일하는 분이 안 오면 시작 30분 뒤부터 '안 왔어요'를 누를 수 있어요. 먼저 전화해 주세요.",
  '같은 가게에 신고가 3건 쌓이면 운영자가 살펴보고 이용을 멈출 수 있어요.',
];
