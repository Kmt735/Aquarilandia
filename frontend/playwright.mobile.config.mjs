import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './testes/e2e',
  testMatch: ['mobile.spec.mjs', 'checkout-real.spec.mjs', 'endereco-cep.spec.mjs', 'admin-operacoes.spec.mjs'],
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  reporter: [['list']],
  outputDir: 'test-results/mobile',
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'celular-320', use: { browserName: 'chromium', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
    { name: 'android-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 } },
    { name: 'iphone-390', use: { ...devices['iPhone 13'], browserName: 'webkit', deviceScaleFactor: 1 } },
  ],
})
