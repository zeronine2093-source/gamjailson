import { describe, expect, it } from 'vitest';
import { canMarkNoShow, cancelKind, penalty, startOf } from '../src/domain/cancel';
import { reasonsFor, validateReport } from '../src/domain/report';
import { createMockApi } from '../src/data/mockApi';

const H = 3_600_000;
const now = new Date('2027-03-10T09:00:00+09:00');
const ago = (h: number) => new Date(now.getTime() - h * H);

describe('취소 기록 종류', () => {
  it('24시간 전까지 free, 3시간 전까지 late, 그 안은 very_late', () => {
    expect(cancelKind(new Date(now.getTime() + 25 * H), now)).toBe('free');
    expect(cancelKind(new Date(now.getTime() + 24 * H), now)).toBe('free');
    expect(cancelKind(new Date(now.getTime() + 10 * H), now)).toBe('late');
    expect(cancelKind(new Date(now.getTime() + 3 * H), now)).toBe('late');
    expect(cancelKind(new Date(now.getTime() + 2 * H), now)).toBe('very_late');
  });
  it('근무 시각은 한국 시간', () => {
    expect(startOf('2027-03-10', '09:00').getTime()).toBe(now.getTime());
  });
  it('노쇼는 시작 30분 뒤부터', () => {
    expect(canMarkNoShow(ago(0.4), now)).toBe(false);
    expect(canMarkNoShow(ago(0.5), now)).toBe(true);
  });
});

describe('경고와 신청 제한', () => {
  it('노쇼 1번은 막지 않아요', () => {
    expect(penalty([{ kind: 'no_show', at: ago(24) }], now).blockedUntil).toBeUndefined();
  });
  it('30일 안 노쇼 2번이면 마지막 일로부터 7일 막아요', () => {
    const p = penalty([{ kind: 'no_show', at: ago(24 * 10) }, { kind: 'very_late', at: ago(24) }], now);
    expect(p.strikes).toBe(2);
    expect(p.blockedUntil?.getTime()).toBe(ago(24).getTime() + 7 * 24 * H);
  });
  it('7일이 지나면 풀려요', () => {
    expect(penalty([{ kind: 'no_show', at: ago(24 * 10) }, { kind: 'no_show', at: ago(24 * 8) }], now).blockedUntil).toBeUndefined();
  });
  it('늦은 취소 3번 = 노쇼 1번', () => {
    const late = [1, 2, 3].map((d) => ({ kind: 'late' as const, at: ago(24 * d) }));
    expect(penalty(late, now).strikes).toBe(1);
    expect(penalty([...late, { kind: 'no_show', at: ago(1) }], now).blockedUntil).toBeDefined();
  });
  it('30일 지난 기록과 운영자가 지운 기록은 안 세요', () => {
    const p = penalty([{ kind: 'no_show', at: ago(24 * 31) }, { kind: 'no_show', at: ago(2), excused: true }, { kind: 'no_show', at: ago(1) }], now);
    expect(p.strikes).toBe(1);
  });
  it('3번이면 운영자 검토', () => {
    expect(penalty([1, 2, 3].map((d) => ({ kind: 'no_show' as const, at: ago(24 * d) })), now).review).toBe(true);
  });
});

describe('신고', () => {
  it('상황별 사유', () => {
    expect(reasonsFor('application', 'owner')).toContain('연락 없이 안 왔어요');
    expect(reasonsFor('application', 'senior')).toContain('임금을 안 줘요');
    expect(reasonsFor('job', 'senior')).toContain('허위 공고 같아요');
  });
  it('기타는 설명이 있어야 해요', () => {
    expect(validateReport({ kind: 'report', target: 'job', targetId: 'j', reason: '기타', detail: '' })).toBeTruthy();
    expect(validateReport({ kind: 'report', target: 'job', targetId: 'j', reason: '허위 공고 같아요', detail: '' })).toBeNull();
    expect(validateReport({ kind: 'report', target: 'job', reason: '허위 공고 같아요', detail: '' })).toBeTruthy();
  });
});

describe('예시 데이터에서도 같은 규칙', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('확정된 일 취소 → 기록 종류를 돌려주고 사장님께 알림, 신고는 고객센터에 쌓여요', async () => {
    const api = createMockApi(mem());
    const d = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const j = await api.createJob('store-1', { task: '설거지', date: d, start: '10:00', end: '13:00', headcount: 1, hourlyWage: 11000, note: '' });
    const a = await api.apply('sen-1', j.id);
    await api.confirm(a.id);
    const kind = await api.cancelApplication(a.id);
    expect(kind).toBe('free');
    expect((await api.notifications('owner')).some((n) => n.title.includes('못 온대요'))).toBe(true);
    await api.submitReport({ kind: 'report', target: 'job', targetId: 'job-1', reason: '허위 공고 같아요', detail: '' });
    const reps = await api.myReports();
    expect(reps[0].status).toBe('received');
    expect(reps[0].targetLabel).toBeTruthy();
  });
});
