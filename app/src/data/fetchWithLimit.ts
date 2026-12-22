/** 지하상가처럼 신호가 약한 곳에서 '불러오는 중'에 끝없이 멈추지 않게, 이 시간이 지나면 끊고 다시 시도하게 해요 */
export const FETCH_LIMIT_MS = 20_000;

/** 토스 로그인·본인인증처럼 우리 서버가 다른 회사 서버에 물어보는 일은 더 오래 걸려요 */
const FUNCTION_LIMIT_MS = 45_000;
const limitFor = (input: RequestInfo | URL) => (/\/functions\/v1\//.test(input instanceof Request ? input.url : String(input)) ? FUNCTION_LIMIT_MS : FETCH_LIMIT_MS);

export async function fetchWithLimit(input: RequestInfo | URL, init: RequestInit = {}, limit = limitFor(input)): Promise<Response> {
  const ctl = new AbortController();
  const outer = init.signal;
  const stop = () => ctl.abort();
  if (outer?.aborted) stop();
  outer?.addEventListener('abort', stop);
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    stop();
  }, limit);
  try {
    const res = await fetch(input, { ...init, signal: ctl.signal });
    // 머리글만 오고 내용이 끊기는 경우까지 시간 안에 받아요. (여기서 쓰는 응답은 모두 짧은 JSON)
    const body = res.status === 204 || res.status === 304 ? null : await res.arrayBuffer();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } catch (e) {
    // AbortError 여야 supabase 가 또 20초씩 다시 기다리지 않고 바로 알려 줘요
    if (late) throw new DOMException('network timeout', 'AbortError');
    throw e;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', stop);
  }
}
