// 블라인드 상호평가 + 출근 기록.
// - 개별 평가(누가, 어떤 점수)는 평가받은 사람에게도, 다른 사람에게도 보여 주지 않아요.
// - 화면에는 집계만 나가고, 평가가 MIN_REVIEWS_TO_SHOW 개 미만이면 집계도 숨겨요
//   (한두 개면 누가 남겼는지 짐작할 수 있어서).
import type { Application, Job, Rating, Role } from './types';

export const MIN_REVIEWS_TO_SHOW = 3;
export const LATE_GRACE_MIN = 10; // 시작 10분 넘어 출근하면 지각

export interface ReviewRow {
  applicationId: string;
  from: Role;
  rating: Rating;
}

export interface RatingSummary {
  count: number;
  good: number;
  /** count < MIN_REVIEWS_TO_SHOW 이면 undefined (아직 공개 안 함) */
  goodPercent?: number;
}

export interface SeniorRecord {
  confirmed: number; // 확정된 일 (취소 제외)
  worked: number; // 실제로 출근한 일
  noShow: number;
  late: number;
  /** 출근율 = worked / (worked + noShow), 기록 없으면 undefined */
  attendancePercent?: number;
  rating: RatingSummary; // 사장님들이 이 어르신께 준 평가의 집계
  byTask: { task: string; rating: RatingSummary }[]; // 업무별 평가 집계
  regularStores: number; // 두 번 이상 일한 가게 수 (단골)
}

export interface StoreRecord {
  completedShifts: number;
  rating: RatingSummary; // 어르신들이 이 가게에 준 평가의 집계
}

const WORKED: Application['status'][] = ['checked_in', 'checked_out', 'completed'];

export function summarize(ratings: Rating[]): RatingSummary {
  const good = ratings.filter((r) => r === 'good').length;
  const count = ratings.length;
  return {
    count,
    good,
    goodPercent: count >= MIN_REVIEWS_TO_SHOW ? Math.round((good / count) * 100) : undefined,
  };
}

export function isLate(app: Application, job: Job): boolean {
  if (!app.checkInAt) return false;
  const start = new Date(`${job.date}T${job.start}:00`);
  return new Date(app.checkInAt).getTime() - start.getTime() > LATE_GRACE_MIN * 60_000;
}

export function seniorRecord(seniorId: string, apps: Application[], jobs: Job[], reviews: ReviewRow[]): SeniorRecord {
  const mine = apps.filter((a) => a.seniorId === seniorId);
  const jobOf = (id: string) => jobs.find((j) => j.id === id)!;
  const worked = mine.filter((a) => WORKED.includes(a.status));
  // 노쇼 = 연락 없이 안 옴 + 근무 3시간 안 취소 (운영자가 지운 건 빼고)
  const noShow = mine.filter((a) => !a.excusedAt && (a.status === 'no_show' || (a.status === 'cancelled' && a.cancelKind === 'very_late'))).length;
  const ids = new Set(mine.map((a) => a.id));
  const ownerReviews = reviews.filter((r) => r.from === 'owner' && ids.has(r.applicationId));
  const taskOf = (appId: string) => jobOf(mine.find((a) => a.id === appId)!.jobId).task;
  const tasks = [...new Set(ownerReviews.map((r) => taskOf(r.applicationId)))];
  const storeCounts = new Map<string, number>();
  worked.forEach((a) => {
    const s = jobOf(a.jobId).storeId;
    storeCounts.set(s, (storeCounts.get(s) ?? 0) + 1);
  });
  return {
    confirmed: mine.filter((a) => a.status !== 'applied' && a.status !== 'cancelled').length,
    worked: worked.length,
    noShow,
    late: worked.filter((a) => isLate(a, jobOf(a.jobId))).length,
    attendancePercent: worked.length + noShow > 0 ? Math.round((worked.length / (worked.length + noShow)) * 100) : undefined,
    rating: summarize(ownerReviews.map((r) => r.rating)),
    byTask: tasks.map((task) => ({ task, rating: summarize(ownerReviews.filter((r) => taskOf(r.applicationId) === task).map((r) => r.rating)) })),
    regularStores: [...storeCounts.values()].filter((n) => n >= 2).length,
  };
}

export function storeRecord(storeId: string, apps: Application[], jobs: Job[], reviews: ReviewRow[]): StoreRecord {
  const jobIds = new Set(jobs.filter((j) => j.storeId === storeId).map((j) => j.id));
  const ids = new Set(apps.filter((a) => jobIds.has(a.jobId)).map((a) => a.id));
  return {
    completedShifts: apps.filter((a) => jobIds.has(a.jobId) && a.status === 'completed').length,
    rating: summarize(reviews.filter((r) => r.from === 'senior' && ids.has(r.applicationId)).map((r) => r.rating)),
  };
}

/** 어르신이 일 자세히에서 보는 한 줄 */
export function storeRecordLine(r: StoreRecord): string {
  if (r.rating.goodPercent === undefined) return '아직 평가가 적어요 (3명 이상 모이면 보여 드려요)';
  return `일해 본 분 ${r.rating.count}명 중 ${r.rating.good}명이 "좋았어요"`;
}
