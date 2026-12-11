import { describe, expect, it } from 'vitest';
import { createMockApi } from '../src/data/mockApi';
import { today } from '../src/data/seed';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('연락처 공개와 흐름', () => {
  it('확정 전엔 서로 연락처가 없고, 확정 후에 보임', async () => {
    const api = createMockApi(mem());
    const app = await api.apply('sen-1', 'job-1');
    let list = await api.applicants('job-1');
    expect(list.find((x) => x.application.id === app.id)!.senior.phone).toBeUndefined();
    expect((await api.getJob('sen-1', 'job-1'))!.ownerPhone).toBeUndefined();

    await api.confirm(app.id);
    list = await api.applicants('job-1');
    expect(list.find((x) => x.application.id === app.id)!.senior.phone).toBe('010-2345-6789');
    expect((await api.getJob('sen-1', 'job-1'))!.ownerPhone).toBeDefined();
  });

  it('인원 초과 확정은 막힘', async () => {
    const api = createMockApi(mem());
    await api.confirm('app-b');
    await expect(api.confirm('app-c')).rejects.toThrow();
  });

  it('출근은 확정된 일만', async () => {
    const api = createMockApi(mem());
    await expect(api.checkIn('app-b', 'qr')).rejects.toThrow();
    await api.confirm('app-b');
    await expect(api.checkIn('app-b', 'qr')).rejects.toThrow(/근로계약서/);
    await api.agreeContract('app-b');
    const a = await api.checkIn('app-b', 'qr');
    expect(a.status).toBe('checked_in');
  });

  it('요금제를 바꾸면 API가 보내는 기록 범위가 바뀜', async () => {
    const api = createMockApi(mem());
    expect((await api.applicants('job-1'))[0].record.attendancePercent).toBeUndefined();
    await api.setOwnerPlan('store-1', 'plus');
    expect((await api.applicants('job-1')).find((x) => x.senior.id === 'sen-3')!.record.attendancePercent).toBeDefined();
  });

  it('오늘 일 목록', async () => {
    const api = createMockApi(mem());
    expect((await api.listJobs('sen-1', today(), today())).length).toBe(3);
  });
});

describe('서류함', () => {
  it('완료된 근무가 그달 지급명세 자료로 모임', async () => {
    const api = createMockApi(mem());
    const month = today().slice(0, 7);
    await api.confirm('app-b');
    await api.agreeContract('app-b');
    await api.checkIn('app-b', 'qr');
    await api.checkOut('app-b');
    await api.complete('app-b');
    const rows = await api.wageStatement('store-1', month);
    expect(rows.find((r) => r.seniorName === '박○수')).toMatchObject({ workDays: 1, totalWage: 33000, incomeTax: 0 });
  });
});
