import type { CapacitorConfig } from '@capacitor/cli';

// 스토어용 앱(안드로이드·아이폰) 설정.
// appId 는 스토어에 한 번 올리면 바꿀 수 없어요.
const config: CapacitorConfig = {
  appId: 'com.gamjailson.app',
  appName: '감자일손',
  webDir: 'dist',
  backgroundColor: '#FFE8A3',
  android: {
    // 웹앱과 같은 화면을 쓰되, 디버그 빌드에서만 크롬 개발자도구 연결 허용
    webContentsDebuggingEnabled: false,
  },
};

export default config;
