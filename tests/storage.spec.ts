import { expect, test } from "@playwright/test";
import { runFullFlow, tab } from "./helpers";

test("서버 저장 → 다른 브라우저에서 이어서 하기 → 복제 → 삭제", async ({ page, browser }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await runFullFlow(page);

  // 제품명을 바꿔 다른 테스트 작업과 구분
  const name = `저장 테스트 ${Date.now()}`;
  await tab(page, "기획안").click();
  await page.locator('input[value="(대화에서 입력한 제품명)"]').fill(name);
  await expect(page.getByText("서버에 저장됨")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("저장 중…")).toHaveCount(0, { timeout: 20_000 });

  // 다른 브라우저(빈 저장소)에서 목록 → 이어서 하기
  const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const q = await other.newPage();
  q.on("dialog", (d) => void d.accept());
  await q.goto("/");
  await q.getByRole("button", { name: "작업 목록" }).click();
  const card = q.locator("aside div.rounded-xl", { hasText: name }).first();
  await expect(card).toBeVisible();
  await expect(card).toContainText("이미지 ✓");
  await card.getByRole("button", { name: "이어서 하기" }).click();

  // 이미지는 서버에서 받아옴
  await tab(q, "미리보기").click();
  await expect(q.locator("[data-detail-page] img").first()).toBeVisible({ timeout: 20_000 });
  await expect(q.locator("header ol")).toContainText("이미지 ✓");

  // 복제 후 삭제
  await q.getByRole("button", { name: "작업 목록" }).click();
  await q.locator("aside div.rounded-xl", { hasText: name }).first().getByRole("button", { name: "복제" }).click();
  const copy = q.locator("aside div.rounded-xl", { hasText: `${name} (복사본)` });
  await expect(copy).toBeVisible();
  await copy.getByRole("button", { name: "삭제" }).click();
  await expect(copy).toHaveCount(0);
  await other.close();
});
