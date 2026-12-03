import { generateKeyPairSync } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// 자동 테스트: API 키 없이(데모 모드) 전체 흐름을 확인합니다.
// 먼저 `npm run build` 후 `npm test` (빌드된 앱을 두 개 띄웁니다: 로그인 없음 / 로그인 있음)

const OPEN_PORT = 3200;
const AUTH_PORT = 3201;
const GOOGLE_PORT = 3202;

// ⑥ 구글 시트: 테스트마다 새 서비스 계정 키를 만들어 가짜 구글 서버(tests/mock-google.mjs)와 연결
// (워커 프로세스도 같은 키를 쓰도록 환경 변수에 한 번만 만듦)
if (!process.env.TEST_GOOGLE_PRIVATE_KEY_B64) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.TEST_GOOGLE_PRIVATE_KEY_B64 = Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" })).toString("base64");
  process.env.TEST_GOOGLE_PUBLIC_KEY_B64 = Buffer.from(publicKey.export({ type: "spki", format: "pem" })).toString("base64");
}
export const MOCK_GOOGLE = `http://localhost:${GOOGLE_PORT}`;
const SHEETS_ENV = {
  GOOGLE_SHEET_ID: "test-sheet",
  GOOGLE_API_BASE: MOCK_GOOGLE,
  GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({
    client_email: "chatbot@test.iam.gserviceaccount.com",
    private_key: Buffer.from(process.env.TEST_GOOGLE_PRIVATE_KEY_B64!, "base64").toString("utf8"),
    token_uri: `${MOCK_GOOGLE}/token`,
  }),
};

const DEMO_ENV = {
  ANTHROPIC_API_KEY: "",
  OPENAI_API_KEY: "",
  BLOB_READ_WRITE_TOKEN: "",
  BLOB_STORE_ID: "",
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
      testMatch: /(flow|mobile|storage|review|psd|channel|sheets|insights|guides|promo)\.spec\.ts/,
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
      command: "node tests/mock-google.mjs",
      port: GOOGLE_PORT,
      reuseExistingServer: false,
      env: { MOCK_GOOGLE_PORT: String(GOOGLE_PORT), MOCK_GOOGLE_PUBLIC_KEY_B64: process.env.TEST_GOOGLE_PUBLIC_KEY_B64! },
    },
    {
      command: `npx next start -p ${OPEN_PORT}`,
      port: OPEN_PORT,
      reuseExistingServer: false,
      env: { ...DEMO_ENV, ...SHEETS_ENV, APP_PASSWORD: "" },
    },
    {
      command: `npx next start -p ${AUTH_PORT}`,
      port: AUTH_PORT,
      reuseExistingServer: false,
      env: { ...DEMO_ENV, ...SHEETS_ENV, APP_PASSWORD: "test-password" },
    },
  ],
});
