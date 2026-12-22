import { defineConfig } from '@apps-in-toss/web-framework/config';

// 토스 앱인토스 설정. appName 은 콘솔에 등록한 값과 똑같아야 하고, 등록한 뒤에는 바꿀 수 없어요.
export default defineConfig({
  appName: 'haruilson',
  permissions: [
    { name: 'geolocation', access: 'access' }, // 가까운 순, 출근 확인, 가게 위치
    { name: 'camera', access: 'access' }, // 가게 QR 찍고 출근
  ],
  navigationBar: { withBackButton: true },
  webBundleDir: 'dist-toss',
});
