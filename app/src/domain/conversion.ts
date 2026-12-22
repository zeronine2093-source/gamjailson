// 정식 채용 전환: 단기로 만난 어르신을 사장님이 계속 고용하고 싶을 때,
// 앱 밖 직거래 대신 앱 안에서 전환하도록 만드는 장치.
// 수수료율은 노무사 확인 후 확정. 유료직업소개 고시 상한(3개월 임금의 30%)을 넘지 않게 막아 둡니다.

export const LEGAL_CAP_RATE = 0.3; // 고시 상한 (확인 필요)
export const LEGAL_CAP_MONTHS = 3;
/** 아직 미정. 정해지면 여기만 바꾸면 됩니다. undefined 면 화면에 "별도 안내"로 표시. */
export const CONVERSION_FEE_RATE: number | undefined = undefined;

export interface HireProposal {
  id: string;
  storeId: string;
  seniorId: string;
  monthlyWage: number;
  status: 'proposed' | 'accepted' | 'declined';
  createdAt: string;
  /** 사장님 화면: 그분과 마지막으로 끝낸 근무 (이름·연락처를 볼 수 있는 화면) */
  applicationId?: string;
}

export function conversionFee(monthlyWage: number, rate = CONVERSION_FEE_RATE): number | undefined {
  if (rate === undefined) return undefined;
  const cap = monthlyWage * LEGAL_CAP_MONTHS * LEGAL_CAP_RATE;
  return Math.min(Math.floor(monthlyWage * LEGAL_CAP_MONTHS * rate), cap);
}

/** 약관 직접채용 조항 기간: 앱에서 처음 만난 날부터 이 기간 안에 앱 밖에서 채용하면 전환 수수료 대상 (약관 검토 필요) */
export const DIRECT_HIRE_WINDOW_MONTHS = 6;
