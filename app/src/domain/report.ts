// 신고·문의. 신고한 사람은 운영자만 알아요. 신고당한 쪽에는 누가 신고했는지 보이지 않아요.
import type { Role } from './types';

/** job: 공고, store: 가게, application: 함께 일한 근무(상대방), none: 일반 문의 */
export type ReportTarget = 'job' | 'store' | 'application' | 'none';
export type ReportKind = 'report' | 'inquiry';
export type ReportStatus = 'received' | 'reviewing' | 'done';

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  received: '접수됐어요',
  reviewing: '확인 중이에요',
  done: '처리 끝났어요',
};

export const DETAIL_MAX = 1000;
/** 하루에 보낼 수 있는 신고·문의 수 (서버도 같은 숫자) */
export const REPORTS_PER_DAY = 10;
/** 같은 사람·가게에 이만큼 쌓이면 운영자 화면 맨 위에 표시 */
export const REPORTS_TO_FLAG = 3;

/** 상황별 사유 목록 */
export function reasonsFor(target: ReportTarget, role: Role): string[] {
  if (target === 'none') return ['쓰는 법 문의', '노쇼 기록 사정 설명', '오류·고장', '개인정보·탈퇴', '기타'];
  if (target === 'application' && role === 'owner') return ['연락 없이 안 왔어요', '일하다 말없이 가 버렸어요', '폭언·괴롭힘', '물건 파손·도난', '기타'];
  if (target === 'application') return ['임금을 안 줘요', '폭언·성희롱', '위험한 일을 시켰어요', '공고와 다른 일을 시켰어요', '현장에 일이 없었어요', '기타'];
  // 공고·가게
  return ['허위 공고 같아요', '공고와 다른 일이에요', '임금을 안 줘요', '폭언·성희롱', '위험한 일이에요', '연락처·돈을 따로 요구해요', '기타'];
}

/** 긴급 연락 (신고 화면 맨 위) */
export const EMERGENCY: { label: string; tel: string; note: string }[] = [
  { label: '경찰 112', tel: '112', note: '위협·폭행 등 위험할 때' },
  { label: '119', tel: '119', note: '다치거나 몸이 아플 때' },
  { label: '고용노동부 1350', tel: '1350', note: '임금 체불·근로 상담' },
  { label: '여성긴급전화 1366', tel: '1366', note: '성희롱·성폭력 상담' },
];

export interface MyReport {
  id: string;
  kind: ReportKind;
  reason: string;
  detail: string;
  status: ReportStatus;
  reply?: string;
  createdAt: string;
  /** 무엇에 대한 신고인지 (예: 감자식당 · 주방 보조) */
  targetLabel?: string;
}

export interface NewReport {
  kind: ReportKind;
  target: ReportTarget;
  targetId?: string;
  reason: string;
  detail: string;
}

export function validateReport(r: NewReport): string | null {
  if (!r.reason) return '사유를 골라 주세요';
  if (r.target !== 'none' && !r.targetId) return '무엇을 신고하는지 알 수 없어요. 화면을 새로 고쳐 주세요';
  if (r.detail.length > DETAIL_MAX) return `설명은 ${DETAIL_MAX}자까지 쓸 수 있어요`;
  if (r.reason === '기타' && r.detail.trim().length < 5) return '기타는 무슨 일인지 짧게 적어 주세요';
  return null;
}
