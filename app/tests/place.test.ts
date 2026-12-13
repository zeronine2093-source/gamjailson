import { describe, expect, it } from 'vitest';
import { workPlace, siteFirstCategory } from '../src/domain/place';
import { isCoreChange } from '../src/domain/jobEdit';
import { createMockApi } from '../src/data/mockApi';

describe('공고 근무지', () => {
  const store = { address: '가게 주소', lat: 1, lng: 2 };
  it('비우면 가게, 적으면 현장', () => {
    expect(workPlace({}, store)).toEqual({ address: '가게 주소', lat: 1, lng: 2, site: false });
    expect(workPlace({ workAddress: '현장' }, store)).toEqual({ address: '현장', lat: undefined, lng: undefined, site: true });
    expect(siteFirstCategory('인테리어·시공')).toBe(true);
    expect(siteFirstCategory('한식·일반 식당')).toBe(false);
  });
  it('근무지가 바뀌면 지원자에게 다시 확인', () => {
    const base = { task: 'a', date: '2027-01-01', start: '09:00', end: '12:00', headcount: 1, hourlyWage: 11000, note: '' };
    expect(isCoreChange(base, { ...base, workAddress: '새 현장' })).toBe(true);
    expect(isCoreChange(base, { ...base })).toBe(false);
  });
  it('계약서 일하는 곳은 현장 주소', async () => {
    const api = createMockApi(null);
    const a = await api.apply('sen-1', 'job-5');
    await api.confirm(a.id);
    const c = await api.contract(a.id);
    expect(c.rows.find((r) => r[0] === '일하는 곳')![1]).toBe('대구 수성구 범어동 ○○아파트');
  });
});
