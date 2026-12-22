import { describe, expect, it } from 'vitest';
import { createMockApi } from '../src/data/mockApi';
import { statementCsv } from '../src/domain/documents';
import { kstMonth } from '../src/domain/kst';
import { postErrors } from '../src/domain/postRules';
import { cityOf, inCity } from '../src/domain/region';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('공고 입력 확인', () => {
  const now = new Date('2026-12-22T12:00:00+09:00');
  const ok = { dates: ['2026-12-22'], start: '13:00', end: '16:00', headcount: 1, wage: 11_000 };
  it('날짜를 지우면 못 올려요', () => expect(postErrors({ ...ok, dates: [''] }, now)[0]).toMatch(/날짜/));
  it('맞게 적으면 통과', () => expect(postErrors(ok, now)).toEqual([]));
  it('오늘 이미 지난 시간', () => expect(postErrors({ ...ok, start: '11:00' }, now)[0]).toMatch(/지난 시간/));
  it('최저임금 미만과 0을 더 적은 시급', () => {
    expect(postErrors({ ...ok, wage: 10_000 }, now)[0]).toMatch(/최저임금/);
    expect(postErrors({ ...ok, wage: 110_000 }, now)[0]).toMatch(/0을 하나 더/);
  });
  it('빈칸·소수 인원, 밤을 넘기는 시간', () => {
    expect(postErrors({ ...ok, headcount: 0 }, now)).toHaveLength(1);
    expect(postErrors({ ...ok, headcount: 1.5 }, now)).toHaveLength(1);
    expect(postErrors({ ...ok, start: '22:00', end: '02:00' }, now)[0]).toMatch(/밤 12시/);
    expect(postErrors({ ...ok, wage: NaN }, now)).toHaveLength(1);
  });
});

describe('지역', () => {
  it('시 이름, 시장, 구 이름 순서로 짐작', () => {
    expect(cityOf('대구 중구 큰장로')).toBe('대구');
    expect(cityOf('큰장로26길 1', 'dg-seomun')).toBe('대구');
    expect(cityOf('수성구 범어동')).toBe('대구');
    expect(cityOf('중구 어딘가')).toBeUndefined();
  });
  it('모르는 지역의 공고는 숨기지 않음', () => {
    expect(inCity('서울', '중구 어딘가')).toBe(true);
    expect(inCity('서울', '대구 중구')).toBe(false);
  });
});

describe('공고 내리기·내 정보·계약서·채용 제안', () => {
  it('확정한 분이 있으면 못 내리고, 내린 공고엔 신청 못 함', async () => {
    const api = createMockApi(mem());
    await api.confirm('app-b');
    await expect(api.closeJob('job-1')).rejects.toThrow(/확정/);
    await api.unconfirm('app-b');
    await api.closeJob('job-1');
    await expect(api.apply('sen-1', 'job-1')).rejects.toThrow(/마감/);
    expect((await api.listJobs('sen-1', '2000-01-01', '2999-01-01')).some((v) => v.job.id === 'job-1')).toBe(false);
  });
  it('확정된 근무가 있으면 가게 위치는 못 바꾸고 이름은 바꿀 수 있음', async () => {
    const api = createMockApi(mem());
    await api.confirm('app-b');
    const s = await api.storeInfo('store-1');
    const base = { name: '새 이름', category: s.category, address: s.address, lat: s.lat, lng: s.lng };
    await expect(api.updateStore('store-1', { ...base, address: '서울 다른 곳' })).rejects.toThrow(/위치/);
    await api.updateStore('store-1', base);
    expect((await api.storeInfo('store-1')).name).toBe('새 이름');
  });
  it('내 정보 고치기가 저장됨', async () => {
    const api = createMockApi(mem());
    await api.updateProfile('sen-1', { ...(await api.myProfile('sen-1')), district: '대구 중구', wantedTasks: ['설거지'] });
    expect(await api.myProfile('sen-1')).toMatchObject({ district: '대구 중구', wantedTasks: ['설거지'] });
  });
  it('확정된 근무는 사장님 계약서 목록에 나오고, 지난 일은 내 기록에 나옴', async () => {
    const api = createMockApi(mem());
    await api.confirm('app-b');
    expect((await api.storeContracts('store-1', kstMonth())).map((c) => c.applicationId)).toContain('app-b');
    expect((await api.myHistory('sen-1')).length).toBe(12);
  });
  it('동의한 계약서는 가게 이름을 바꿔도 그대로', async () => {
    const api = createMockApi(mem());
    await api.confirm('app-b');
    await api.agreeContract('app-b');
    const st = await api.storeInfo('store-1');
    await api.updateStore('store-1', { ...st, name: '바뀐 가게' });
    expect((await api.contract('app-b')).rows[0][1]).toMatch(/망원 국수집/);
  });
  it('엑셀 자료에 수식이 들어가지 않음', () => {
    const row = { workDays: 1, totalWage: 1, incomeTax: 0, localTax: 0 };
    expect(statementCsv('2026-12', [{ ...row, seniorName: '=HYPERLINK("x","y")' }]).split('\n')[1]).toBe(`2026-12,"'=HYPERLINK(""x"",""y"")",1,1,0,0`);
  });
  it('채용 제안은 한 번만 답할 수 있음', async () => {
    const api = createMockApi(mem());
    const h = await api.proposeHire('store-1', 'sen-1', 1_000_000);
    await api.respondHire(h.id, true);
    expect((await api.myHireProposals('sen-1'))[0]).toMatchObject({ status: 'accepted', storeName: '망원 국수집' });
    await expect(api.respondHire(h.id, false)).rejects.toThrow();
  });
});
