import { describe, expect, it } from 'vitest';
import { shortMinutes } from '../src/domain/worked';

const job = { date: '2026-12-23', start: '11:00', end: '14:00' };
const at = (t: string) => `2026-12-23T${t}:00+09:00`;

describe('공고 시간보다 짧게 일한 시간', () => {
  it('제때 오고 제때 가면 0, 일찍 오거나 늦게 간 건 세지 않아요', () => {
    expect(shortMinutes(job, at('10:50'), at('14:10'))).toBe(0);
  });
  it('늦은 출근과 이른 퇴근을 더해요', () => {
    expect(shortMinutes(job, at('11:20'), at('13:30'))).toBe(50);
  });
  it('시작 전에 출근·퇴근을 다 눌러도 공고 시간보다 길어지지 않아요', () => {
    expect(shortMinutes(job, at('10:40'), at('10:41'))).toBe(180);
  });
  it('기록이 없으면 0, 자정을 넘는 근무도 계산해요', () => {
    expect(shortMinutes(job, at('11:00'))).toBe(0);
    expect(shortMinutes({ date: '2026-12-23', start: '22:00', end: '02:00' }, at('22:00'), '2026-12-24T01:00:00+09:00')).toBe(60);
  });
});
