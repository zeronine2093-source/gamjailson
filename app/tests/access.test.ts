import { expect, it } from 'vitest';
import { wrongRole } from '../src/domain/access';

it('다른 역할의 화면이면 안내를 보여 줘요', () => {
  expect(wrongRole('senior', '/o/post')).toBe('senior');
  expect(wrongRole('owner', '/s/shifts')).toBe('owner');
});
it('내 화면, 함께 쓰는 화면, 공고 보기는 그대로', () => {
  for (const p of ['/s/jobs', '/s/jobs/1', '/o/today', '/help', '/onboard', '/store']) expect(wrongRole('owner', p)).toBeNull();
  for (const p of ['/s/shifts', '/help', '/onboard', '/']) expect(wrongRole('senior', p)).toBeNull();
  expect(wrongRole(null, '/o/post')).toBeNull();
  expect(wrongRole('admin', '/o/post')).toBeNull();
});
