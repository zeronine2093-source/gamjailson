// 업무별 세부 할 일 (공고 등록 때 체크 → 공고 상세 '할 일 목록')
import { taskKind } from '../components/ui';

const BY_KIND: Record<string, string[]> = {
  kitchen: ['채소·재료 손질', '조리 보조', '배식·그릇 담기', '주방 정리'],
  dish: ['설거지', '식기 정리', '음식물 쓰레기 정리', '주방 바닥 청소'],
  serve: ['배식', '주문 받기', '음식 나르기', '테이블 정리'],
  shop: ['상품 진열', '포장', '계산 보조', '재고 정리'],
  carry: ['짐 나르기', '상하차', '분류', '정리 정돈'],
  build: ['자재 나르기', '현장 청소', '철거 보조', '공구 정리'],
  clean: ['바닥 청소', '화장실 청소', '쓰레기 정리', '유리·창문 닦기'],
  other: ['정리 정돈', '심부름', '안내', '청소'],
};

export const MAX_TODOS = 6;

export function todoOptions(task: string): string[] {
  return BY_KIND[taskKind(task)] ?? BY_KIND.other;
}
