// 급여 지급 방식은 아직 확정 전이에요 (노무사·PG 확인 필요).
// 화면과 데이터 코드는 이 인터페이스만 보고, 실제 방식은 provider 하나만 바꿔 끼우면 됩니다.
//
//  - direct : 사장님이 어르신 계좌로 급여를 직접 보내고, 앱은 이용료만 결제
//  - escrow : 사장님이 공고 확정 때 (급여+이용료)를 앱에 먼저 결제하고,
//             근무 완료 처리 후 PG사 지급대행으로 어르신 계좌에 입금

export type PayoutMethod = 'direct' | 'escrow';

export interface Quote {
  wage: number; // 어르신이 받는 급여
  fee: number; // 감자일손 이용료
  ownerChargedByApp: number; // 앱이 사장님 카드로 결제하는 금액
}

export interface SettlementInput {
  applicationId: string;
  wage: number;
  fee: number;
  seniorAccountLabel: string; // 은행 ***-1234 김○자
}

export type SettlementState =
  | 'waiting_owner_transfer' // direct: 사장님 송금 대기
  | 'owner_marked_paid' // direct: 사장님이 "보냈어요" 누름
  | 'held' // escrow: 앱이 보관 중 (PG사 에스크로)
  | 'paid_out'; // escrow: 어르신 계좌로 입금 완료

export interface Settlement {
  applicationId: string;
  method: PayoutMethod;
  wage: number;
  fee: number;
  state: SettlementState;
}

export interface PayoutProvider {
  readonly method: PayoutMethod;
  /** 공고 확정 때 사장님께 먼저 결제를 받아야 하는가 */
  readonly prepayOnConfirm: boolean;
  quote(wage: number): Quote;
  /** 공고 등록·완료 화면에 쓰는 안내 문구 */
  copy: {
    ownerWageLine: string;
    seniorPayLine: string;
    ownerDoneAction: string; // 정산 화면의 확인 버튼/체크 문구
  };
  /** 근무 완료(사장님 시간 확인) 후 정산 */
  settle(input: SettlementInput): Promise<Settlement>;
}
