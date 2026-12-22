/** 토스 앱인토스용 빌드인지 (vite build --mode toss). 웹·스토어 앱 빌드에서는 항상 false 라 토스 코드가 들어가지 않아요. */
export const isToss: boolean = __TOSS__;
