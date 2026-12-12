// 사업자등록번호 형식·검증번호 확인 (국세청 진위 조회 전 1차 거르기)
export function normalizeBizNo(s: string): string {
  return s.replace(/\D/g, '');
}

export function validBizNo(s: string): boolean {
  const d = normalizeBizNo(s).split('').map(Number);
  if (d.length !== 10) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += d[i] * w[i];
  sum += Math.floor((d[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === d[9];
}

export function formatBizNo(s: string): string {
  const n = normalizeBizNo(s);
  return n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 5)}-${n.slice(5)}` : s;
}

export type BizStatus = 'pending' | 'verified' | 'rejected';
export const BIZ_STATUS_LABEL: Record<BizStatus, string> = { pending: '사업자 확인 중', verified: '사업자 확인 완료', rejected: '사업자 확인 안 됨' };
