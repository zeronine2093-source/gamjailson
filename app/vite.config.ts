import { rmSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 토스 앱인토스용 빌드(npm run build:toss)에서만 쓰는 변환.
 * - 화면·약관에 나오는 이름을 감자일손 → 하루일손으로 바꿔요 (소스는 그대로 두고 빌드할 때만).
 * - 토스 검수 기준: 손가락 확대 끄기, 홈 화면 설치용 파일 연결 빼기.
 */
const tossBuild = (): Plugin => ({
  name: 'toss-build',
  enforce: 'pre',
  transform(code, id) {
    if (id.includes('/node_modules/') || !/\/src\/.*\.tsx?$/.test(id) || !code.includes('감자일손')) return null;
    return { code: code.replaceAll('감자일손', '하루일손'), map: null };
  },
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html
        .replaceAll('감자일손', '하루일손')
        .replace('<html lang="ko">', '<html lang="ko" data-platform="toss">')
        .replace('width=device-width, initial-scale=1', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
        .replace(/<link rel="manifest"[^>]*>\n?/, ''),
  },
  // 웹앱 설치·웹 푸시용 파일은 토스에서 쓰지 않아요
  closeBundle() {
    for (const f of ['manifest.webmanifest', 'sw.js']) rmSync(`dist-toss/${f}`, { force: true });
  },
});

// base './' 로 두면 GitHub Pages 하위 경로나 무료 호스팅 어디에 올려도 동작해요.
// --mode toss: 토스 앱인토스용. 결과는 dist-toss 에 따로 나와서 웹·스토어 앱 빌드(dist, ../play)와 섞이지 않아요.
export default defineConfig(({ mode }) => {
  const toss = mode === 'toss';
  return {
    base: toss ? '/' : './',
    define: { __TOSS__: JSON.stringify(toss) },
    plugins: [...(toss ? [tossBuild()] : []), react()],
    ...(toss ? { build: { outDir: 'dist-toss' } } : {}),
  };
});
