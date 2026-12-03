import { defineConfig, devices } from "@playwright/test";

// 자동 테스트: API 키 없이(데모 모드) 전체 흐름을 확인합니다.
// 먼저 `npm run build` 후 `npm test` (빌드된 앱을 두 개 띄웁니다: 로그인 없음 / 로그인 있음)

const OPEN_PORT = 3200;
const AUTH_PORT = 3201;
const DEMO_ENV = {
  ANTHROPIC_API_KEY: "",
  OPENAI_API_KEY: "",
  BLOB_READ_WRITE_TOKEN: "",
  LOCAL_DATA_DIR: "test-results/.data",
};

export default defineConfig({
  testDir: "tests",
  timeout: 90_000,
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: { trace: "off", acceptDownloads: true, locale: "ko-KR", screenshot: "only-on-failure" },
  projects: [
    { name: "unit", testMatch: /unit\.spec\.ts/ },
    {
      name: "app",
      testMatch: /(flow|mobile|storage|review|psd|channel)\.spec\.ts/,
      use: { baseURL: `http://localhost:${OPEN_PORT}`, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "auth",
      testMatch: /auth\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${AUTH_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npx next start -p ${OPEN_PORT}`,
      port: OPEN_PORT,
      reuseExistingServer: false,
      env: { ...DEMO_ENV, APP_PASSWORD: "" },
    },
    {
      command: `npx next start -p ${AUTH_PORT}`,
      port: AUTH_PORT,
      reuseExistingServer: false,
      env: { ...DEMO_ENV, APP_PASSWORD: "test-password" },
    },
  ],
});
