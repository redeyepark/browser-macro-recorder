import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing';

// @TEST:MACRO-001 — selector 생성기·스토리지 등 utils 모듈 단위 테스트 설정
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    environment: 'happy-dom',
    coverage: {
      provider: 'v8',
      include: ['utils/**/*.ts'],
      exclude: ['utils/types.ts'],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85,
      },
    },
  },
});
