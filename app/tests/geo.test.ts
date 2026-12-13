import { describe, expect, it } from 'vitest';
import { CHECKIN_RADIUS_M, distanceLabel, sortByDistance } from '../src/domain/geo';

describe('가까운 순', () => {
  const me = { lat: 37.556, lng: 126.906 };
  const items = [
    { id: 'far', lat: 35.87, lng: 128.58 },
    { id: 'none' },
    { id: 'near', lat: 37.557, lng: 126.907 },
  ];
  it('내 위치 기준으로 정렬하고 위치 없는 공고는 뒤로', () => {
    expect(sortByDistance(items, me, (x) => x).map((x) => x.id)).toEqual(['near', 'far', 'none']);
  });
  it('내 위치를 모르면 그대로', () => {
    expect(sortByDistance(items, null, (x) => x).map((x) => x.id)).toEqual(['far', 'none', 'near']);
  });
  it('거리 표시', () => {
    expect(distanceLabel(540)).toBe('걸어서 8분');
    expect(distanceLabel(2345)).toBe('2.3km');
    expect(distanceLabel(240_000)).toBe('240km');
  });
  it('출근 확인 거리는 1km', () => expect(CHECKIN_RADIUS_M).toBe(1000));
});
