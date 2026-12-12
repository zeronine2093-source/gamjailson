import { describe, expect, it } from 'vitest';
import { createMockApi } from '../src/data/mockApi';

describe('공고 수정', () => {
  it('지원자가 있으면 시급 내리기 막고, 핵심 조건 바뀌면 다시 확인', async () => {
    const api = createMockApi(null);
    const job = (await api.ownerJobs('store-1')).find((j) => j.id === 'job-1')!;
    const a = await api.apply('sen-1', job.id);
    const base = { task: job.task, date: job.date, start: job.start, end: job.end, headcount: job.headcount, hourlyWage: job.hourlyWage, note: job.note };
    await expect(api.updateJob(job.id, { ...base, hourlyWage: job.hourlyWage - 100 })).rejects.toThrow('올리기만');
    await api.updateJob(job.id, { ...base, note: '메모만 바꿈' });
    expect((await api.myShifts('sen-1')).find((s) => s.application.id === a.id)!.application.jobChangedAt).toBeUndefined();
    await api.updateJob(job.id, { ...base, hourlyWage: job.hourlyWage + 500 });
    const s = (await api.myShifts('sen-1')).find((x) => x.application.id === a.id)!;
    expect(s.application.jobChangedAt).toBeTruthy();
    await api.cancelApplication(a.id);
    expect((await api.myShifts('sen-1')).some((x) => x.application.id === a.id)).toBe(false);
  });
});
