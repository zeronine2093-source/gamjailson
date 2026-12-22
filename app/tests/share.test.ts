import { describe, expect, it } from 'vitest';
import { shareText } from '../src/components/ShareJob';
import type { Job } from '../src/domain/types';

describe('공고 알리기 글', () => {
  it('오늘·내일 대신 날짜로, 받는 돈과 장소까지 적어요', () => {
    const job = { id: 'j', task: '설거지', headcount: 2, date: '2026-12-23', start: '11:00', end: '14:00', hourlyWage: 11000 } as Job;
    expect(shareText(job, '서문 국수집', '대구 중구 큰장로26길 45')).toBe(
      '[하루일손] 서문 국수집 · 설거지 2명 구해요\n12월 23일(수) 11:00 ~ 14:00\n받는 돈 33,000원 (시급 11,000원)\n일하는 곳: 대구 중구 큰장로26길 45');
  });
});
