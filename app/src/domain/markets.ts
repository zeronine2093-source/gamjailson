// 시장·상가 묶음 (DB markets 표와 같은 id). 가게는 하나에 속할 수 있어요.
export interface Market {
  id: string;
  name: string;
  city: '서울' | '대구';
}

export const MARKETS: Market[] = [
  { id: 'dg-seomun', name: '서문시장', city: '대구' },
  { id: 'dg-chilseong', name: '칠성시장', city: '대구' },
  { id: 'dg-gyodong', name: '교동시장', city: '대구' },
  { id: 'dg-bongdeok', name: '봉덕시장', city: '대구' },
  { id: 'dg-gwanmun', name: '관문시장', city: '대구' },
  { id: 'dg-sinmae', name: '신매시장', city: '대구' },
  { id: 'se-mangwon', name: '망원시장', city: '서울' },
  { id: 'se-namdaemun', name: '남대문시장', city: '서울' },
  { id: 'se-gwangjang', name: '광장시장', city: '서울' },
  { id: 'se-gyeongdong', name: '경동시장', city: '서울' },
  { id: 'se-tongin', name: '통인시장', city: '서울' },
  { id: 'se-garak', name: '가락시장', city: '서울' },
];

export function marketName(id?: string | null): string | undefined {
  return MARKETS.find((m) => m.id === id)?.name;
}
