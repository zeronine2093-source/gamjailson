import { describe, expect, it } from 'vitest';
import { validBizNo, formatBizNo } from '../src/domain/bizno';
import { jobPay, payBreakdown } from '../src/domain/fees';
import { createMockApi } from '../src/data/mockApi';

describe('사업자번호 검증', () => {
  it('검증번호가 맞는 번호만 통과', () => {
    expect(validBizNo('220-81-62517')).toBe(true);
    expect(validBizNo('220-81-62518')).toBe(false);
    expect(validBizNo('123')).toBe(false);
    expect(formatBizNo('2208162517')).toBe('220-81-62517');
  });
});

describe('5인 이상 가산수당 (DB job_pay 와 같은 값)', () => {
  it('5인 미만은 가산 없음', () => {
    expect(jobPay({ hourlyWage: 10700, start: '20:00', end: '23:30' })).toBe(37450);
  });
  it('야간·연장 50%', () => {
    expect(jobPay({ hourlyWage: 10700, start: '09:00', end: '12:00', fivePlus: true })).toBe(32100);
    expect(jobPay({ hourlyWage: 10700, start: '20:00', end: '23:30', fivePlus: true })).toBe(45475);
    expect(jobPay({ hourlyWage: 10700, start: '08:00', end: '19:00', fivePlus: true })).toBe(133750);
    expect(jobPay({ hourlyWage: 10700, start: '04:00', end: '10:00', fivePlus: true })).toBe(74900);
    const b = payBreakdown(10700, '20:00', '23:30', true);
    expect(b.base + b.night + b.overtime).toBe(b.total);
  });
});

describe('QR 출근 (예시 데이터)', () => {
  it('확정·계약 동의한 오늘 일에만 출근', async () => {
    const api = createMockApi(null);
    await expect(api.checkInByQr('sen-1', 'store-1', 'wrong')).rejects.toThrow('QR이 맞지 않아요');
    const p = await api.ownerProgress('store-1');
    expect(p.jobs).toBeGreaterThan(0);
  });
});
