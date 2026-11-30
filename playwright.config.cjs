/* eslint-disable */
/**
 * Конфигурация e2e-тестов интерфейса Unitman.
 *
 * Два независимых проекта:
 * - `mock` — быстрый UI-контур, где `/api/**` заменён моками. Нужен для
 *   негативных состояний, ошибок сети и внешних систем (AI, OpenCode, OAuth).
 * - `live` — реальный браузер против собранного фронта и бэкенда. Включается
 *   `E2E_LIVE_STACK=1`; здесь проверяются CORS, cookie, JWT и настоящая БД.
 *
 * Файл в формате CommonJS: `package.json` объявляет `"type": "module"`, а
 * Node.js 20 не умеет загружать `.ts`-конфиг в ESM-режиме.
 */
const { defineConfig, devices } = require("@playwright/test");

const PORT = Number(process.env.E2E_PORT || 5173);
const MOCK_BASE_URL =
  process.env.E2E_MOCK_BASE_URL || `http://127.0.0.1:${PORT}`;
const LIVE = process.env.E2E_LIVE_STACK === "1";
const LIVE_BASE_URL =
  process.env.E2E_BASE_URL || "http://127.0.0.1:18033";
const ARTIFACTS_DIR =
  process.env.E2E_ARTIFACTS_DIR || "./e2e/.artifacts";
const REPORT_DIR = process.env.E2E_REPORT_DIR || "e2e/report";

const projects = [
  {
    name: "mock",
    testMatch: /e2e[\\/]tests[\\/].*\.spec\.ts/u,
    use: { ...devices["Desktop Chrome"], baseURL: MOCK_BASE_URL },
  },
];

if (LIVE) {
  projects.push({
    name: "live",
    testMatch: /e2e[\\/]live[\\/].*\.spec\.ts/u,
    fullyParallel: false,
    use: {
      ...devices["Desktop Chrome"],
      baseURL: LIVE_BASE_URL,
      serviceWorkers: "block",
      locale: "ru-RU",
      timezoneId: "Asia/Yekaterinburg",
    },
  });
}

module.exports = defineConfig({
  testDir: "./e2e",
  outputDir: ARTIFACTS_DIR,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // Повторы включены и локально: Chromium в контейнерах периодически
  // прерывает загрузку модулей Vite с ERR_NETWORK_CHANGED. Для live-контура
  // повтор только один: детерминированные падения не маскируются.
  retries: LIVE ? 1 : 2,
  // Ограничиваем параллелизм: Vite не успевает прогреться при большом числе
  // воркеров. Live-контур серийный, потому что работает с общей БД.
  workers: LIVE
    ? 1
    : process.env.E2E_WORKERS
      ? Number(process.env.E2E_WORKERS)
      : 2,
  reporter: [
    ["list"],
    ["html", { outputFolder: REPORT_DIR, open: "never" }],
  ],
  expect: { timeout: 30_000 },
  use: {
    actionTimeout: 30_000,
    navigationTimeout: 30_000,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects,
  globalSetup: LIVE
    ? require.resolve("./e2e/live/global-setup.ts")
    : undefined,
  // Vite нужен только mock-проекту. Live работает против собранного фронта.
  webServer: LIVE
    ? undefined
    : {
        command: `yarn dev --host 127.0.0.1 --port ${PORT}`,
        url: MOCK_BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
        env: {
          // Относительный baseURL: запросы идут на тот же origin, где живёт
          // dev server, а Playwright перехватывает `/api/**` до Vite.
          VITE_API_HOST: "/api",
          VITE_CENTRIFUGE_HOST:
            "ws://127.0.0.1:5180/connection/websocket",
          VITE_DEFAULT_LOCALE: "ru",
          VITE_FALLBACK_LOCALE: "en",
          VITE_DEBUG_PROGRESS: "false",
        },
      },
});
