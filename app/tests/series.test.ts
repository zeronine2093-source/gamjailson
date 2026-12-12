import { describe, expect, it } from 'vitest';
import { seriesDates, isoWeekday } from '../src/domain/series';
import { chainCandidates } from '../src/domain/chain';
import { createMockApi } from '../src/data/mockApi';
import { today } from '../src/data/seed';

describe('매주 반복 공고', () => {
  it('요일에 맞는 날만, 4주 안, 종료일까지', () => {
    const ds = seriesDates([1, 3], '2027-01-04', '2027-12-31'); // 2027-01-04 = 월
    expect(isoWeekday('2027-01-04')).toBe(1);
    expect(ds.slice(0, 3)).toEqual(['2027-01-04', '2027-01-06', '2027-01-11']);
    expect(ds.length).toBe(8);
    expect(seriesDates([1], '2027-01-04', '2027-01-10')).toEqual(['2027-01-04']);
  });
  it('예시 데이터: 반복 만들면 공고가 생기고, 단골 먼저 공개는 일해 본 분만 봐요', async () => {
    const api = createMockApi(null);
    const s = await api.createSeries('store-3', { task: '설거지', date: today(), start: '09:00', end: '12:00', headcount: 1, hourlyWage: 11000, note: '', weekdays: [1, 2, 3, 4, 5, 6, 7], until: '2099-12-31', priorityHours: 2 });
    const jobs = (await api.ownerJobs('store-3')).filter((j) => j.seriesId === s.id);
    expect(jobs.length).toBe(28);
    expect((await api.listJobs('sen-2', today(), today())).some((v) => v.job.seriesId === s.id)).toBe(false); // 처음인 분은 2시간 뒤에 봐요
    const regular = (await api.listJobs('sen-1', today(), today())).find((v) => v.job.seriesId === s.id)!; // sen-1 은 store-3 단골
    expect(regular.workedHere).toBe(true);
  });
});

describe('같은 날 이어서 일하기', () => {
  it('같은 시장·같은 날·3시간 안에 이어지는 공고만', async () => {
    const api = createMockApi(null);
    const all = await api.listJobs('sen-1', today(), today());
    const base = all.find((v) => v.job.id === 'job-1')!;
    expect(chainCandidates(base, all).map((v) => v.job.id)).toEqual(['job-4']);
  });
});
