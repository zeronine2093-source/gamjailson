import { platformFee } from '../domain/fees';
import type { PayoutProvider, Settlement, SettlementInput } from './types';

/**
 * 선결제 + 완료 후 입금 방식 (검토 중, 아직 연결 안 됨).
 * 앱이 직접 돈을 보관하면 전자금융업 등록 문제가 생길 수 있어서,
 * 실제로는 PG사의 에스크로/지급대행 API를 여기 settle() 안에서 부르게 됩니다.
 */
export const escrowPayout: PayoutProvider = {
  method: 'escrow',
  prepayOnConfirm: true,
  quote(wage) {
    const fee = platformFee(wage);
    return { wage, fee, ownerChargedByApp: wage + fee };
  },
  copy: {
    ownerWageLine: '일하신 분 급여 (확정 때 미리 결제)',
    seniorPayLine: '사장님 확인 후 감자일손이 계좌로 보내 드려요',
    ownerDoneAction: '근무 시간 확인했어요 (급여 지급 시작)',
  },
  async settle(_input: SettlementInput): Promise<Settlement> {
    throw new Error('escrow 지급은 아직 PG사와 연결되지 않았어요');
  },
};
