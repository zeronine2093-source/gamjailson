import { platformFee } from '../domain/fees';
import type { PayoutProvider, Settlement, SettlementInput } from './types';

/** 지금 MVP 기본값: 급여는 사장님 → 어르신 직접, 앱은 이용료만 */
export const directPayout: PayoutProvider = {
  method: 'direct',
  prepayOnConfirm: false,
  quote(wage) {
    const fee = platformFee(wage);
    return { wage, fee, ownerChargedByApp: fee };
  },
  copy: {
    ownerWageLine: '일하신 분 급여 (직접 지급)',
    seniorPayLine: '사장님이 오늘 안에 계좌로 보내 드려요',
    ownerDoneAction: '급여 보냈어요 (일하신 분께 알림)',
  },
  async settle(input: SettlementInput): Promise<Settlement> {
    return {
      applicationId: input.applicationId,
      method: 'direct',
      wage: input.wage,
      fee: input.fee,
      state: 'waiting_owner_transfer',
    };
  },
};
