import { directPayout } from './direct';
import { escrowPayout } from './escrow';
import type { PayoutMethod, PayoutProvider } from './types';

export * from './types';

const providers: Record<PayoutMethod, PayoutProvider> = {
  direct: directPayout,
  escrow: escrowPayout,
};

/** VITE_PAYOUT_METHOD=escrow 로 바꾸면 화면 문구와 결제 흐름이 함께 바뀝니다. */
export function getPayout(method?: string): PayoutProvider {
  const m = (method ?? import.meta.env.VITE_PAYOUT_METHOD ?? 'direct') as PayoutMethod;
  return providers[m] ?? directPayout;
}
