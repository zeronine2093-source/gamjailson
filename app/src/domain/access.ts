// 한 계정은 일하는 분이거나 사장님이에요. 다른 쪽 화면을 열면 빈 화면이나 오류 대신 안내를 보여 줘요.
import type { Role } from './types';

/** 이 화면을 쓸 수 없는 역할이면 그 역할을 돌려줘요. 사장님도 일자리 목록과 공고는 볼 수 있어요 */
export function wrongRole(role: Role | 'admin' | null, path: string): Role | null {
  if (role === 'senior' && /^\/o(\/|$)/.test(path)) return 'senior';
  if (role === 'owner' && /^\/s(\/|$)/.test(path) && !/^\/s\/jobs(\/|$)/.test(path)) return 'owner';
  return null;
}
