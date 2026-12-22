import type { LatLng } from '../domain/geo';
import type { HireProposal } from '../domain/conversion';
import type { DailyContract, StatementRow } from '../domain/documents';
import type { DisclosedRecord, OwnerPlan } from '../domain/disclosure';
import type { SeniorRecord } from '../domain/reputation';
import type { ConfirmSettings } from '../domain/confirm';
import type { CancelKind, PenaltyView } from '../domain/cancel';
import type { MyReport, NewReport } from '../domain/report';
import type { Application, ApplicationStatus, Job, JobSeries, Rating, Role, SeniorProfile, Store } from '../domain/types';

export interface JobView {
  job: Job;
  store: Store;
  distanceLabel: string; // 걸어서 8분
  ownerPhone?: string; // 확정된 신청자에게만
  storeLine: string; // 어르신들이 남긴 가게 평가 집계 (개별 평가는 비공개)
  /** 내가 전에 일해 본 가게 */
  workedHere?: boolean;
  /** 최근 90일 '사장님 늦은 취소' (근무 24시간 안 확정 취소) */
  ownerLateCancels?: number;
}

export interface MyShift {
  application: Application;
  view: JobView;
}

export interface ApplicantView {
  application: Application;
  senior: Omit<SeniorProfile, 'phone'> & { phone?: string }; // 확정 전엔 phone 없음
  /** 사장님 요금제에 맞춰 서버가 잘라서 보낸 기록 (집계만) */
  record: DisclosedRecord;
  /** 같은 시장에서 일해 본 횟수 / 우리 가게에서 일해 본 횟수 (어느 가게인지는 안 보여요) */
  marketShifts?: number;
  storeShifts?: number;
}

export interface NewJobInput {
  task: string;
  date: string;
  start: string;
  end: string;
  headcount: number;
  hourlyWage: number;
  note: string;
  todos?: string[];
  /** 이 시간 동안은 우리 가게에서 일해 본 분께만 먼저 보여요 */
  priorityHours?: number;
  /** 일하는 곳 (비우면 가게 주소) */
  workAddress?: string;
  workLat?: number;
  workLng?: number;
}

/** 알림함 한 줄 (서버가 만들어요) */
export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  /** 앱 안 주소, 예: /s/shifts */
  link: string;
  createdAt: string;
  readAt?: string;
}

/** 내 정보 고치기 (일하는 분·사장님 공통 + 일하는 분 항목) */
export interface MyProfile {
  name: string;
  phone: string;
  /** 일하는 분만 */
  ageBand?: string;
  /** '서울 마포구' 처럼 시까지 */
  district?: string;
  experience?: string;
  wantedTasks?: string[];
}

export interface StoreEdit {
  name: string;
  category: string;
  address: string;
  lat?: number;
  lng?: number;
  /** 새로 적었을 때만 보내요. 바꾸면 사업자 확인을 다시 받아요 */
  bizNo?: string;
}

/** 근로계약서·지난 일 목록 한 줄 */
export interface WorkRecord {
  applicationId: string;
  status: ApplicationStatus;
  date: string;
  start: string;
  end: string;
  task: string;
  /** 일하는 분에게는 가게 이름, 사장님에게는 일한 분 이름 */
  who: string;
  pay: number;
  agreedAt?: string;
}

export interface MyHireProposal extends HireProposal {
  storeName: string;
}

export interface NewSeriesInput extends NewJobInput {
  weekdays: number[];
  until: string;
}

/** 화면이 쓰는 데이터 창구. 지금은 mockApi, 나중에 supabaseApi 로 교체. */
export interface Api {
  // 어르신
  listJobs(seniorId: string, from: string, to: string): Promise<JobView[]>;
  getJob(seniorId: string, jobId: string): Promise<JobView | undefined>;
  /** 지원. 가게 설정에 따라 바로 확정될 수 있어요 (status 로 확인) */
  apply(seniorId: string, jobId: string, message?: string): Promise<Application>;
  myShifts(seniorId: string): Promise<MyShift[]>;
  /** pos: 화면에서 방금 찾은 위치. 없으면 새로 찾아요 */
  checkIn(applicationId: string, method: 'location' | 'qr', pos?: LatLng): Promise<Application>;
  undoCheckIn(applicationId: string): Promise<Application>;
  checkOut(applicationId: string): Promise<Application>;
  /** 바뀐 조건 확인했어요 */
  ackJobChange(applicationId: string): Promise<void>;
  /** 신청 취소. 확정된 일도 취소할 수 있고, 어떻게 기록됐는지 돌려줘요 (src/domain/cancel.ts) */
  cancelApplication(applicationId: string): Promise<CancelKind>;
  /** 신청했다가 취소된 공고인지 (다시 신청할 수 없어요) */
  wasCancelled(seniorId: string, jobId: string): Promise<boolean>;
  /** 내 노쇼·늦은 취소 경고와 신청 제한 */
  myPenalty(seniorId: string): Promise<PenaltyView>;
  // 사장님
  createJob(storeId: string, input: NewJobInput): Promise<Job>;
  /** 공고마다 지원·확정 인원 (앞으로의 공고) */
  jobCounts(storeId: string): Promise<Record<string, { applied: number; confirmed: number }>>;
  ownerJobs(storeId: string): Promise<Job[]>;
  /** 공고 수정. 지원자가 있으면 시급은 올리기만, 핵심 조건이 바뀌면 지원자에게 다시 확인받아요 */
  updateJob(jobId: string, input: NewJobInput): Promise<Job>;
  /** 공고 내리기. 확정한 분이 있으면 먼저 확정을 취소해야 해요 */
  closeJob(jobId: string): Promise<void>;
  /** 매주 반복 공고: 앞으로 4주치를 자동으로 올리고, 날이 지나면 계속 채워요 */
  createSeries(storeId: string, input: NewSeriesInput): Promise<JobSeries>;
  ownerSeries(storeId: string): Promise<JobSeries[]>;
  stopSeries(seriesId: string): Promise<void>;
  setMarket(storeId: string, marketId: string | null): Promise<void>;
  ownerPlan(storeId: string): Promise<OwnerPlan>;
  setOwnerPlan(storeId: string, plan: OwnerPlan): Promise<void>; // 데모용, 실제로는 결제 후 서버가 바꿈
  confirmSettings(storeId: string): Promise<ConfirmSettings>;
  setConfirmSettings(storeId: string, s: ConfirmSettings): Promise<void>;
  applicants(jobId: string): Promise<ApplicantView[]>;
  /** 내 가게 정보 (5인 이상, 사업자 확인 상태 포함) */
  storeInfo(storeId: string): Promise<Store>;
  updateStore(storeId: string, input: StoreEdit): Promise<void>;
  /** 아직 끝나지 않은 확정 근무가 있는지 (있으면 가게 위치를 못 바꿔요) */
  hasUpcomingWork(storeId: string): Promise<boolean>;
  setFivePlus(storeId: string, fivePlus: boolean): Promise<void>;
  /** 첫 화면 미션용: 올린 공고 수, 확정한 사람 수 */
  ownerProgress(storeId: string): Promise<{ jobs: number; confirmed: number }>;
  /** 출근 QR에 넣을 가게 비밀값 (사장님 본인만) */
  storeQr(storeId: string): Promise<string>;
  /** QR 새로 만들기: 예전 QR(사진 포함)은 바로 못 써요. 새 값을 돌려줘요 */
  rotateStoreQr(storeId: string): Promise<string>;
  /** 휴대폰 카메라로 가게 QR을 찍으면 오늘 확정된 일에 출근. 신청 id를 돌려줘요 */
  checkInByQr(seniorId: string, storeId: string, secret: string): Promise<string>;
  confirm(applicationId: string): Promise<Application>;
  unconfirm(applicationId: string): Promise<Application>;
  todayShifts(storeId: string, date: string): Promise<ApplicantView[]>;
  complete(applicationId: string): Promise<Application>;
  markNoShow(applicationId: string): Promise<Application>;
  /** 출근을 못 눌렀지만 일하신 분: 공고 시간대로 일한 것으로 기록 */
  markAttended(applicationId: string): Promise<Application>;
  /** 정식 채용 제안 (앱 안에서 전환) */
  proposeHire(storeId: string, seniorId: string, monthlyWage: number): Promise<HireProposal>;
  hireProposals(storeId: string): Promise<HireProposal[]>;
  /** 일하는 분: 새 일 알림을 켰는지. 서버가 아직 지원하지 않으면 undefined (버튼을 숨겨요) */
  jobAlert(): Promise<boolean | undefined>;
  setJobAlert(on: boolean): Promise<void>;
  /** 일하는 분: 받은 정식 채용 제안 */
  myHireProposals(seniorId: string): Promise<MyHireProposal[]>;
  respondHire(proposalId: string, accept: boolean): Promise<void>;
  // 서류 대행
  contract(applicationId: string): Promise<DailyContract>;
  agreeContract(applicationId: string): Promise<Application>;
  /** 사장님: 그달 확정된 근무의 계약서 목록 */
  storeContracts(storeId: string, month: string): Promise<WorkRecord[]>;
  /** 일하는 분: 그제까지 끝난 일 (최근 50건) */
  myHistory(seniorId: string): Promise<WorkRecord[]>;
  /** month = YYYY-MM, 완료된 근무 기준 */
  wageStatement(storeId: string, month: string): Promise<StatementRow[]>;
  // 공통
  myProfile(userId: string): Promise<MyProfile>;
  updateProfile(userId: string, input: MyProfile): Promise<void>;
  getApplication(applicationId: string): Promise<MyShift | undefined>;
  /** 블라인드 평가: 남길 수만 있고, 상대가 나에게 남긴 개별 평가를 읽는 API는 일부러 없어요. */
  rate(applicationId: string, from: Role, rating: Rating): Promise<void>;
  /** 내가 남긴 평가만 다시 볼 수 있어요 (수정용). */
  myRating(applicationId: string, from: Role): Promise<Rating | undefined>;
  /** 어르신 본인 기록 (집계만) */
  myRecord(seniorId: string): Promise<SeniorRecord>;
  /** month = YYYY-MM, 완료(사장님 확인)된 일 기준 */
  myEarnings(seniorId: string, month: string): Promise<{ count: number; total: number }>;
  // 신고·문의
  submitReport(input: NewReport): Promise<void>;
  myReports(): Promise<MyReport[]>;
  // 알림
  /** 내 알림 (최근 50개). role 은 예시 데이터에서만 써요 */
  notifications(role: Role): Promise<AppNotification[]>;
  /** 읽음 표시 (ids 없으면 전부) */
  markNotificationsRead(role: Role, ids?: string[]): Promise<void>;
  subscribe(fn: () => void): () => void;
}
