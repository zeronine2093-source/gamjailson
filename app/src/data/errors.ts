// 서버·브라우저가 주는 영어 오류를 어르신·사장님이 이해할 수 있는 한국어로 바꿔요.
// 원문은 개발자 확인용으로 콘솔에만 남겨요.
type Raw = { message?: string; code?: string; status?: number } | Error | string | unknown;

const HANGUL = /[가-힣]/;

const RULES: Array<[RegExp, string]> = [
  [/42501|permission denied|row-level security|not allowed/i, '이 작업을 할 수 있는 권한이 없어요. 다시 로그인한 뒤 해 주세요.'],
  [/23505|duplicate key|already exists|already registered/i, '이미 등록된 정보예요.'],
  [/23514|23502|check constraint|not-null|null value|invalid input/i, '입력한 내용을 다시 확인해 주세요.'],
  [/23503|foreign key/i, '연결된 정보를 찾을 수 없어요. 화면을 새로 고친 뒤 다시 해 주세요.'],
  [/PGRST301|jwt|session|refresh token|not authenticated|auth session missing/i, '로그인이 끝났어요. 다시 로그인해 주세요.'],
  [/failed to fetch|network|load failed|timeout|timed out|abort|fetch/i, '인터넷 연결을 확인한 뒤 다시 해 주세요.'],
  [/rate limit|too many/i, '요청이 너무 많아요. 잠시 후 다시 해 주세요.'],
  [/geolocation|position/i, '위치를 못 찾았어요. 위치 권한을 허용해 주세요.'],
];

export const FALLBACK = '잠시 문제가 생겼어요. 잠시 후 다시 해 주세요.';

export function toKorean(err: Raw): string {
  const e = (typeof err === 'object' && err !== null ? err : { message: String(err ?? '') }) as { message?: string; code?: string };
  const msg = e.message ?? '';
  if (msg && HANGUL.test(msg)) return msg; // 우리가 만든 한국어 문구는 그대로
  if (msg || e.code) console.warn('[하루일손 오류 원문]', e.code ?? '', msg);
  const hay = `${e.code ?? ''} ${msg}`;
  for (const [re, ko] of RULES) if (re.test(hay)) return ko;
  return FALLBACK;
}

export class AppError extends Error {
  constructor(raw: Raw) {
    super(toKorean(raw));
    this.name = 'AppError';
  }
}
