import { kstDate } from '../domain/kst';
import type { ReviewRow } from '../domain/reputation';
import type { Application, Job, Rating, SeniorProfile, Store } from '../domain/types';

// 화면 시안과 같은 예시 데이터 (실제 가게·인물 아님)
export const isoDate = kstDate;
export const today = () => isoDate(new Date());
const daysAgo = (n: number) => isoDate(new Date(Date.now() - n * 86_400_000));

export function seed() {
  const d = today();
  const stores: Store[] = [
    { id: 'store-1', name: '망원 국수집', category: '한식·일반 식당', address: '서울 마포구 망원동', lat: 37.556, lng: 126.905, bizStatus: 'verified', marketId: 'se-mangwon' },
    { id: 'store-4', name: '망원시장 반찬가게', category: '판매·반찬', address: '서울 마포구 망원시장', lat: 37.5558, lng: 126.9063, bizStatus: 'verified', marketId: 'se-mangwon' },
    { id: 'store-5', name: '수성 바른인테리어', category: '인테리어·시공', address: '대구 수성구 동대구로 (사무실)', lat: 35.858, lng: 128.63, bizStatus: 'verified' },
    { id: 'store-2', name: '성산동 어린이집 급식실', category: '급식소·구내식당', address: '서울 마포구 성산동', lat: 37.566, lng: 126.91 },
    { id: 'store-3', name: '합정 한식당', category: '한식·일반 식당', address: '서울 마포구 합정동', lat: 37.549, lng: 126.914 },
  ];
  const jobs: Job[] = [
    { id: 'job-1', storeId: 'store-1', task: '주방 보조', date: d, start: '11:00', end: '14:00', headcount: 1, hourlyWage: 11000, note: '편한 신발만 신고 오세요. 앞치마는 가게에 있어요.', status: 'open', todos: ['채소·재료 손질', '배식·그릇 담기', '주방 정리'] },
    { id: 'job-2', storeId: 'store-2', task: '급식 배식·정리', date: d, start: '11:30', end: '13:30', headcount: 1, hourlyWage: 10800, note: '위생모와 장갑은 드려요.', status: 'open' },
    { id: 'job-4', storeId: 'store-4', task: '매장 보조(진열·포장)', date: d, start: '14:30', end: '17:30', headcount: 1, hourlyWage: 11200, note: '반찬 포장과 진열을 도와주세요.', status: 'open', todos: ['상품 진열', '포장'] },
    { id: 'job-5', storeId: 'store-5', task: '현장 보조(인테리어·시공)', date: d, start: '08:00', end: '17:00', headcount: 2, hourlyWage: 13000, note: '안전화는 저희가 빌려 드려요. 점심 제공.', status: 'open', todos: ['자재 나르기', '현장 청소'], workAddress: '대구 수성구 범어동 ○○아파트', workLat: 35.859, workLng: 128.625 },
    { id: 'job-3', storeId: 'store-3', task: '설거지', date: d, start: '17:00', end: '21:00', headcount: 1, hourlyWage: 11500, note: '저녁 식사 드려요.', status: 'open' },
    // 밤에 열어 봐도 볼 일이 있게 내일·모레 일도 넣어요
    { id: 'job-6', storeId: 'store-3', task: '홀 서빙', date: daysAgo(-1), start: '11:00', end: '15:00', headcount: 2, hourlyWage: 11500, note: '점심 식사 드려요.', status: 'open', todos: ['주문 받기', '상 치우기'] },
    { id: 'job-7', storeId: 'store-5', task: '짐 운반·상하차', date: daysAgo(-2), start: '09:00', end: '13:00', headcount: 1, hourlyWage: 14000, note: '장갑은 드려요.', status: 'open' },
  ];
  const seniors: SeniorProfile[] = [
    { id: 'sen-1', name: '김○자', ageBand: '60~64세', district: '서울 마포구', wantedTasks: ['주방 보조', '설거지'], experience: '식당 주방 10년, 단체 급식 경험', phone: '010-2345-6789' },
    { id: 'sen-2', name: '박○수', ageBand: '60~64세', district: '마포구', experience: '회사 구내식당 조리 5년', phone: '010-3456-7890' },
    { id: 'sen-3', name: '이○희', ageBand: '65~69세', district: '마포구', experience: '분식집 운영 8년', phone: '010-4567-8901' },
    { id: 'sen-9', name: '정○호', ageBand: '55~59세', district: '마포구', experience: '물류 창고 6년', phone: '010-5678-9012' },
  ];
  const applications: Application[] = [
    { id: 'app-b', jobId: 'job-1', seniorId: 'sen-2', status: 'applied' },
    { id: 'app-c', jobId: 'job-1', seniorId: 'sen-3', status: 'applied' },
  ];
  const reviews: ReviewRow[] = [];

  // 지난 기록: 출근·지각·노쇼와 서로 남긴 평가 (블라인드, 집계로만 보임)
  type Past = { senior: string; store: string; late?: boolean; noShow?: boolean; ownerSays?: Rating; seniorSays?: Rating };
  const past: Past[] = [
    ...Array.from({ length: 12 }, (_, i): Past => ({ senior: 'sen-1', store: i % 2 ? 'store-2' : 'store-3', late: i === 4, ownerSays: i === 7 ? 'ok' : 'good', seniorSays: 'good' })),
    ...Array.from({ length: 15 }, (_, i): Past => ({ senior: i % 2 ? 'sen-3' : 'sen-9', store: 'store-1', ownerSays: 'good', seniorSays: i < 13 ? 'good' : 'ok' })),
    ...Array.from({ length: 4 }, (_, i): Past => ({ senior: 'sen-3', store: 'store-2', late: i === 1, noShow: i === 3, ownerSays: i === 3 ? undefined : 'good', seniorSays: 'good' })),
  ];
  past.forEach((p, i) => {
    const jobId = `past-job-${i}`;
    const date = daysAgo(3 + i);
    jobs.push({ id: jobId, storeId: p.store, task: '주방 보조', date, start: '11:00', end: '14:00', headcount: 1, hourlyWage: 11000, note: '', status: 'closed' });
    const id = `past-app-${i}`;
    applications.push(
      p.noShow
        ? { id, jobId, seniorId: p.senior, status: 'no_show' }
        : { id, jobId, seniorId: p.senior, status: 'completed', checkInAt: `${date}T11:${p.late ? '25' : '00'}:00`, checkOutAt: `${date}T14:00:00`, checkInMethod: 'location', contractAgreedAt: `${date}T09:00:00` },
    );
    if (p.ownerSays) reviews.push({ applicationId: id, from: 'owner', rating: p.ownerSays });
    if (p.seniorSays && !p.noShow) reviews.push({ applicationId: id, from: 'senior', rating: p.seniorSays });
  });

  return { stores, jobs, seniors, applications, reviews };
}

export const ownerPhones: Record<string, string> = {
  'store-1': '02-333-1234',
  'store-2': '02-333-5678',
  'store-3': '02-333-9012',
  'store-4': '02-333-4321',
};

export const distanceLabels: Record<string, string> = {
  'store-1': '걸어서 8분',
  'store-2': '걸어서 12분',
  'store-3': '버스 15분',
  'store-4': '걸어서 9분',
};
