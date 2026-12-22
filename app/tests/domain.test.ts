import { describe, expect, it } from 'vitest';
import { platformFee, wageFor, minutesBetween } from '../src/domain/fees';
import { summarize, seniorRecord, storeRecordLine, storeRecord, isLate } from '../src/domain/reputation';
import { disclose, recordLines } from '../src/domain/disclosure';
import { conversionFee } from '../src/domain/conversion';
import { getPayout } from '../src/payment';
import { seed } from '../src/data/seed';

describe('이용료', () => {
  it('급여의 10%, 10원 단위 버림', () => expect(platformFee(33_000)).toBe(3_300));
  it('최대 5,000원', () => expect(platformFee(92_000)).toBe(5_000));
  it('급여 계산', () => expect(wageFor(11_000, minutesBetween('11:00', '14:00'))).toBe(33_000));
});

describe('급여 지급 방식 교체', () => {
  it('direct: 앱은 이용료만 결제', () => expect(getPayout('direct').quote(33_000).ownerChargedByApp).toBe(3_300));
  it('escrow: 급여+이용료 선결제', () => expect(getPayout('escrow').quote(33_000).ownerChargedByApp).toBe(36_300));
  it('escrow 정산은 PG 연결 전이라 막혀 있음', async () => {
    await expect(getPayout('escrow').settle({ applicationId: 'x', wage: 1, fee: 0, seniorAccountLabel: '' })).rejects.toThrow();
  });
});

describe('블라인드 평가', () => {
  it('3건 미만이면 비율을 숨김', () => {
    expect(summarize(['good', 'good']).goodPercent).toBeUndefined();
    expect(summarize(['good', 'good', 'bad']).goodPercent).toBe(67);
  });
  it('가게 평가는 집계 문장만', () => {
    const s = seed();
    expect(storeRecordLine(storeRecord('store-1', s.applications, s.jobs, s.reviews))).toBe('일해 본 분 15명 중 13명이 "좋았어요"');
  });
});

describe('출근 기록과 요금제별 공개', () => {
  const s = seed();
  const rec = seniorRecord('sen-3', s.applications, s.jobs, s.reviews);
  it('출근율·노쇼·지각 집계', () => {
    expect(rec.noShow).toBe(1);
    expect(rec.late).toBe(1);
    expect(rec.attendancePercent).toBe(Math.round((rec.worked / (rec.worked + 1)) * 100));
  });
  it('기본 요금제는 출근율·업무별 평가를 받지 않음', () => {
    const d = disclose(rec, 'basic');
    expect(d.attendancePercent).toBeUndefined();
    expect(d.byTask).toBeUndefined();
    expect(recordLines(d)).toHaveLength(1);
  });
  it('플러스는 출근율·지각까지', () => {
    const lines = recordLines(disclose(rec, 'plus'));
    expect(lines.join(' ')).toMatch(/출근율/);
    expect(lines.join(' ')).toMatch(/지각 1번/);
  });
  it('지각 판정: 10분 넘으면 지각', () => {
    const job = { id: 'j', storeId: 's', task: '', date: '2027-01-05', start: '11:00', end: '14:00', headcount: 1, hourlyWage: 11000, note: '', status: 'closed' as const };
    expect(isLate({ id: 'a', jobId: 'j', seniorId: 'x', status: 'completed', checkInAt: '2027-01-05T11:09:00' }, job)).toBe(false);
    expect(isLate({ id: 'a', jobId: 'j', seniorId: 'x', status: 'completed', checkInAt: '2027-01-05T11:11:00' }, job)).toBe(true);
  });
});

describe('정식 채용 전환 수수료', () => {
  it('요율 미정이면 undefined', () => expect(conversionFee(2_000_000)).toBeUndefined());
  it('법정 상한(3개월 임금의 30%)을 넘지 않음', () => expect(conversionFee(2_000_000, 0.5)).toBe(1_800_000));
});

import { detectDropoffs } from '../src/domain/dropoff';
describe('직거래 의심 신호', () => {
  const job = (id: string, storeId: string, date: string) => ({ id, storeId, task: '주방 보조', date, start: '11:00', end: '14:00', headcount: 1, hourlyWage: 11000, note: '', status: 'closed' as const });
  const now = new Date('2027-05-31T12:00:00');
  const jobs = [job('a', 's1', '2027-04-20'), job('b', 's1', '2027-04-25'), job('c', 's1', '2027-05-01'), job('d', 's1', '2027-05-28')];
  const apps = ['a', 'b', 'c'].map((j) => ({ id: j, jobId: j, seniorId: 'x', status: 'completed' as const }));
  it('자주 일하던 짝이 끊기고 가게는 계속 공고 → 표시', () => {
    const s = detectDropoffs(apps, jobs, now);
    expect(s).toHaveLength(1);
    expect(s[0].storeStillPosting).toBe(true);
  });
  it('최근에도 함께 일하면 표시 안 함', () => {
    expect(detectDropoffs([...apps, { id: 'd', jobId: 'd', seniorId: 'x', status: 'completed' as const }], jobs, now)).toHaveLength(0);
  });
});

import { dailyWithholding, monthlyStatement, dailyContract } from '../src/domain/documents';
describe('서류 대행', () => {
  it('일당 15만 원 이하는 세금 없음', () => expect(dailyWithholding(46_000).incomeTax).toBe(0));
  it('일당 20만 원: (20만-15만)×6%×45% = 1,350원, 지방세 135원', () => {
    expect(dailyWithholding(200_000)).toEqual({ incomeTax: 1350, localTax: 135, net: 198_515 });
  });
  it('소액부징수: 1,000원 미만이면 0', () => expect(dailyWithholding(180_000).incomeTax).toBe(0));
  it('월별 명세 합산', () => {
    const rows = monthlyStatement([{ seniorId: 'a', seniorName: '김', dailyWage: 33000 }, { seniorId: 'a', seniorName: '김', dailyWage: 33000 }]);
    expect(rows[0]).toMatchObject({ workDays: 2, totalWage: 66000 });
  });
  it('4시간 근무 계약서엔 휴게 30분 표기', () => {
    const c = dailyContract({ id: 'j', storeId: 's', task: '설거지', date: '2027-01-05', start: '17:00', end: '21:00', headcount: 1, hourlyWage: 11500, note: '', status: 'open' }, { id: 's', name: '가게', category: '', address: '마포구', lat: 0, lng: 0 }, { name: '김○자' });
    expect(c.rows.find((r) => r[0] === '근무 시간')![1]).toMatch(/휴게 30분 포함, 휴게 시간도 임금에 포함/);
  });
});
