import { expect, test } from "@playwright/test";

test("비밀번호 없이는 들어갈 수 없음", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);

  for (const path of ["/api/chat", "/api/plan", "/api/copy", "/api/images/generate", "/api/review", "/api/projects", "/api/files/img-test-123"]) {
    const res = await request.post(path, { data: {} });
    expect(res.status(), path).toBe(401);
  }
  expect((await request.get("/api/projects")).status()).toBe(401);
  // 로그인 전에는 정적 파일(플러그인)도 로그인 화면으로 돌려보냄
  expect((await request.get("/figma-plugin/code.js", { maxRedirects: 0 })).status()).toBe(307);
});

test("틀린 비밀번호는 거절, 맞으면 작업 화면", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("비밀번호").fill("wrong");
  await page.getByPlaceholder("비밀번호").press("Enter");
  await expect(page.getByText("비밀번호가 맞지 않습니다.")).toBeVisible();

  await page.getByPlaceholder("비밀번호").fill("test-password");
  await page.getByPlaceholder("비밀번호").press("Enter");
  await expect(page.getByPlaceholder(/제품에 대해 알려주세요/)).toBeVisible();
});

test("시트의 작업 링크는 로그인 뒤 그 작업으로 이어짐 (다른 사이트로는 안 감)", async ({ page }) => {
  const alerts: string[] = [];
  page.on("dialog", (d) => {
    alerts.push(d.message());
    void d.accept();
  });
  await page.goto("/?project=p-not-exist-123");
  await expect(page).toHaveURL(/\/login\?next=%2F%3Fproject%3Dp-not-exist-123$/);
  await page.getByPlaceholder("비밀번호").fill("test-password");
  await page.getByPlaceholder("비밀번호").press("Enter");
  // 로그인 뒤 그 작업을 열려고 시도 (없는 작업이라 안내)
  await expect.poll(() => alerts.join()).toContain("작업을 찾을 수 없어요");
  expect(new URL(page.url()).search).toBe("");

  // next에 다른 주소를 넣어도 첫 화면으로만 감
  await page.context().clearCookies();
  await page.goto("/login?next=https://evil.example.com/");
  await page.getByPlaceholder("비밀번호").fill("test-password");
  await page.getByPlaceholder("비밀번호").press("Enter");
  await expect(page.getByPlaceholder(/제품에 대해 알려주세요/)).toBeVisible();
  expect(new URL(page.url()).host).toBe("localhost:3201");
});
