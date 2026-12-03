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
