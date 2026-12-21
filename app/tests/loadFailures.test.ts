import { describe, expect, it, vi } from 'vitest';
import { clearLoadFailure, loadFailureMessage, reportLoadFailure, retryLoads, subscribeLoadFailures } from '../src/data/loadFailures';

describe('불러오기 실패 안내', () => {
  it('실패하면 한국어 안내가 뜨고, 다시 시도가 성공하면 사라져요', () => {
    const changed = vi.fn();
    const off = subscribeLoadFailures(changed);
    const retry = vi.fn(() => clearLoadFailure(retry));
    reportLoadFailure(retry, new Error('Failed to fetch'));
    expect(loadFailureMessage()).toContain('인터넷 연결');
    retryLoads();
    expect(retry).toHaveBeenCalledOnce();
    expect(loadFailureMessage()).toBe('');
    expect(changed).toHaveBeenCalledTimes(2);
    off();
  });
});
