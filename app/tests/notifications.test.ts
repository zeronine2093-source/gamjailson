import { describe, expect, it } from 'vitest';
import { createMockApi } from '../src/data/mockApi';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('알림 (서버 트리거 0017 과 같은 규칙)', () => {
  it('신청하면 사장님께, 확정하면 일하는 분께 알림이 가요', async () => {
    const api = createMockApi(mem());
    const app = await api.apply('sen-1', 'job-1');
    const owner = await api.notifications('owner');
    expect(owner[0].kind).toBe('new_applicant');
    expect(owner[0].link).toBe('/o/jobs/job-1');
    expect(await api.notifications('senior')).toHaveLength(0);

    await api.confirm(app.id);
    const senior = await api.notifications('senior');
    expect(senior[0].kind).toBe('confirmed');
    expect(senior[0].title).toContain('확정됐어요');
    expect(senior[0].readAt).toBeUndefined();
  });

  it('확정 취소·결근도 알려 주고, 읽음 표시는 내 알림만', async () => {
    const api = createMockApi(mem());
    const app = await api.apply('sen-1', 'job-1');
    await api.confirm(app.id);
    await api.unconfirm(app.id);
    expect((await api.notifications('senior')).map((n) => n.kind)).toEqual(['unconfirmed', 'confirmed']);
    await api.markNotificationsRead('senior');
    expect((await api.notifications('senior')).every((n) => n.readAt)).toBe(true);
    expect((await api.notifications('owner')).some((n) => !n.readAt)).toBe(true);
  });

  it('알림 문구에 전화번호를 넣지 않아요', async () => {
    const api = createMockApi(mem());
    const app = await api.apply('sen-1', 'job-1');
    await api.confirm(app.id);
    const all = [...(await api.notifications('owner')), ...(await api.notifications('senior'))];
    expect(all.some((n) => /010-\d{3,4}-\d{4}/.test(n.title + n.body))).toBe(false);
  });
});
