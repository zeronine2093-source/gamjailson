// 쿠팡파트너스 광고 배너.
// 배너 번호(id)와 추적 코드(trackingCode)는 쿠팡파트너스 > 다이나믹 배너에서 만든 코드에 들어 있어요.
// 예) new PartnersCoupang.G({"id":123456,"trackingCode":"AF1234567", ...})
// 두 값을 .env.production 의 VITE_COUPANG_ID / VITE_COUPANG_TRACKING 에 넣으면 진짜 배너가 나와요.
// 값이 없으면 개발 화면에서만 '광고 자리' 안내가 보이고, 공개 링크에는 아무것도 안 보여요. (비밀값 아님: 화면에 공개되는 코드예요)

const ID = import.meta.env.VITE_COUPANG_ID as string | undefined;
const TRACKING = import.meta.env.VITE_COUPANG_TRACKING as string | undefined;
const SUB_ID = 'gamjailson';

/** 공정거래위원회 '추천·보증 심사지침'에 따른 대가성 문구. 배너 바로 위에 항상 보여야 해요. */
export const COUPANG_NOTICE = '이 광고는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';

export function coupangSrc(id: string, tracking: string, width = 320, height = 100) {
  const q = new URLSearchParams({ id, template: 'carousel', trackingCode: tracking, subId: SUB_ID, width: String(width), height: String(height), tsource: '' });
  return `https://ads-partners.coupang.com/widgets.html?${q}`;
}

export function CoupangBanner({ where }: { where: string }) {
  if (__TOSS__) return null; // 앱인토스는 토스 광고만 허용해요
  const ready = !!(ID && TRACKING);
  // 공개 링크에는 코드가 들어오기 전까지 빈 광고 칸을 보이지 않아요. (개발 화면에서만 자리 표시)
  if (!ready && !import.meta.env.DEV) return null;
  return (
    <aside className="ad-box" aria-label="광고" data-where={where}>
      <div className="ad-head"><span className="ad-tag">광고</span><span>{COUPANG_NOTICE}</span></div>
      {ready ? (
        <iframe
          title="쿠팡 광고"
          src={coupangSrc(ID!, TRACKING!)}
          width="100%"
          height={100}
          loading="lazy"
          referrerPolicy="unsafe-url"
          style={{ border: 0, display: 'block', borderRadius: 12 }}
        />
      ) : (
        <div className="ad-empty">쿠팡파트너스 배너가 들어갈 자리예요</div>
      )}
    </aside>
  );
}
