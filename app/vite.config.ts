import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' 로 두면 GitHub Pages 하위 경로나 무료 호스팅 어디에 올려도 동작해요.
export default defineConfig({
  base: './',
  plugins: [react()],
});
