import { afterEach, expect, test, vi } from 'vitest';
import { locateForCheckIn, locateToSave } from '../src/data/position';

const at = (accuracy: number) => ({ coords: { latitude: 35.87, longitude: 128.59, accuracy } });
function gps(...answers: (number | { code: number })[]) {
  const calls: PositionOptions[] = [];
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (ok: (p: unknown) => void, no: (e: unknown) => void, o: PositionOptions) => {
    calls.push(o);
    const a = answers.shift()!;
    if (typeof a === 'number') ok(at(a)); else no(a);
  } } });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

test('출근: 정밀 위치가 안 잡히면 대략 위치로 한 번 더 찾아요', async () => {
  const calls = gps({ code: 3 }, 60);
  expect((await locateForCheckIn()).lat).toBe(35.87);
  expect(calls.map((c) => !!c.enableHighAccuracy)).toEqual([true, false]);
});

test('출근: 권한이 꺼져 있으면 다시 찾지 않고 까닭을 말해요', async () => {
  const calls = gps({ code: 1 });
  await expect(locateForCheckIn()).rejects.toThrow(/권한이 꺼져/);
  expect(calls.length).toBe(1);
});

test('가게 위치: 오차가 크면 저장하지 않아요', async () => {
  gps(2000);
  await expect(locateToSave()).rejects.toThrow(/정확하지 않아서/);
  gps(30);
  expect(await locateToSave()).toEqual({ lat: 35.87, lng: 128.59 });
});
