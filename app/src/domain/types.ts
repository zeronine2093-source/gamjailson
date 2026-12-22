// 하루일손 MVP 도메인 모델. DB(supabase/migrations)와 같은 이름을 씁니다.

export type Role = 'senior' | 'owner';

export interface Store {
  id: string;
  name: string;
  category: string; // 업종 (한식·일반 식당, 급식소·구내식당 …)
  address: string;
  /** 비어 있으면 아직 가게에서 위치를 저장하지 않았어요 (QR 로만 출근) */
  lat?: number;
  lng?: number;
  /** 확정 방식 (없으면 사장님이 골라서 확정) */
  autoFirst?: boolean;
  autoRegulars?: boolean;
  /** 상시근로자 5인 이상 (가산수당 적용) */
  fivePlus?: boolean;
  bizStatus?: 'pending' | 'verified' | 'rejected';
  /** 속한 시장·상가 (src/domain/markets.ts) */
  marketId?: string;
}

export type JobStatus = 'open' | 'filled' | 'closed';

export interface Job {
  id: string;
  storeId: string;
  task: string; // 주방 보조, 설거지, 급식 배식 …
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  headcount: number;
  hourlyWage: number; // 원
  note: string;
  status: JobStatus;
  /** 등록 때 가게의 5인 이상 여부 (급여 계산 기준) */
  fivePlus?: boolean;
  /** 세부 할 일 */
  todos?: string[];
  /** 매주 반복 공고에서 만들어졌으면 그 반복 id */
  seriesId?: string;
  /** 이 시각까지는 이 가게에서 일해 본 분께만 보여요 */
  priorityUntil?: string;
  /** 일하는 곳 (비우면 가게 주소). 인테리어처럼 현장이 바뀌는 업종용 */
  workAddress?: string;
  workLat?: number;
  workLng?: number;
}

export interface JobSeries {
  id: string;
  storeId: string;
  task: string;
  weekdays: number[]; // 1=월 … 7=일
  start: string;
  end: string;
  headcount: number;
  hourlyWage: number;
  note: string;
  todos: string[];
  priorityHours: number;
  until: string;
  active: boolean;
  workAddress?: string;
  workLat?: number;
  workLng?: number;
}

export interface ContractSnapshot {
  store: string;
  address: string;
  worker: string;
  task: string;
  date: string;
  start: string;
  end: string;
  wage: number;
  fivePlus: boolean;
  workAddress?: string | null;
}

export type ApplicationStatus =
  | 'applied' // 신청함, 사장님 확정 기다림
  | 'confirmed' // 확정됨 (이때부터 서로 연락처 공개)
  | 'checked_in' // 출근
  | 'checked_out' // 퇴근, 사장님 확인 기다림
  | 'completed' // 사장님이 근무 시간 확인
  | 'cancelled'
  | 'no_show';

export interface Application {
  id: string;
  jobId: string;
  seniorId: string;
  status: ApplicationStatus;
  checkInAt?: string; // ISO
  checkOutAt?: string; // ISO
  checkInMethod?: 'location' | 'qr';
  contractAgreedAt?: string; // 어르신이 일일 근로계약서에 동의한 시각 (출근 전 필수)
  /** 동의한 그때의 계약 내용 (나중에 가게·이름을 바꿔도 그대로) */
  contractSnapshot?: ContractSnapshot;
  message?: string; // 지원할 때 남긴 한마디
  /** 사장님이 날짜·시간·시급·업무를 바꾼 시각 (다시 확인 전까지 남아요) */
  jobChangedAt?: string;
  /** 취소한 시각과 기록 종류 (src/domain/cancel.ts) */
  cancelledAt?: string;
  cancelKind?: 'free' | 'late' | 'very_late';
  /** 운영자가 사정을 인정해 지운 노쇼·늦은 취소 */
  excusedAt?: string;
}

export interface SeniorProfile {
  id: string;
  name: string; // 표시용: 김○자
  ageBand: string; // 60~64세
  district: string;
  experience: string;
  wantedTasks?: string[]; // 관심 업무 (최대 3개)
  phone: string; // 확정 전에는 사장님께 보내지 않음
}

export type Rating = 'good' | 'ok' | 'bad';

export interface Review {
  applicationId: string;
  from: Role;
  rating: Rating;
}
