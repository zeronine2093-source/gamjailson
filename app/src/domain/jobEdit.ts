// 공고 수정 규칙 (DB 0010 guard_job_update 와 같은 규칙)
import type { Job } from './types';

export type JobEdit = Pick<Job, 'task' | 'date' | 'start' | 'end' | 'headcount' | 'hourlyWage' | 'note'> & { todos?: string[]; workAddress?: string };

/** 지원자에게 다시 확인받아야 하는 변경인지 */
export function isCoreChange(before: JobEdit, after: JobEdit): boolean {
  return before.date !== after.date || before.start !== after.start || before.end !== after.end || before.hourlyWage !== after.hourlyWage || before.task !== after.task || (before.workAddress ?? '') !== (after.workAddress ?? '');
}

/** 고칠 수 없는 이유 (없으면 null) */
export function editBlockReason(before: JobEdit, after: JobEdit, c: { active: number; confirmed: number; started: number }): string | null {
  if (c.started > 0) return '이미 출근한 분이 있어서 고칠 수 없어요';
  if (c.active > 0 && after.hourlyWage < before.hourlyWage) return '지원자가 있으면 시급은 올리기만 할 수 있어요';
  if (after.headcount < c.confirmed) return '이미 확정한 인원보다 적게 줄일 수 없어요';
  return null;
}
