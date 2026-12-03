import { devices, expect, test } from "@playwright/test";
import { tab } from "./helpers";

test.use({ ...devices["iPhone 13"], browserName: "chromium" });

test("모바일: 채팅 → 기획안 → 미리보기, 가로 스크롤 없음", async ({ page }) => {
  await page.goto("/");
  const noHorizontalScroll = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  expect(await noHorizontalScroll()).toBe(true);
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("모바일 테스트 제품");
  await page.getByRole("button", { name: "전송" }).click();
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();

  // 기획안이 만들어지면 기획안 화면으로 넘어감
  await expect(page.getByText("섹션 구성안")).toBeVisible();
  expect(await noHorizontalScroll()).toBe(true);

  await tab(page, "미리보기").click();
  const preview = page.locator("[data-detail-page]");
  await expect(preview).toBeVisible();
  // 미리보기는 화면 폭에 맞게 줄어듦
  const box = await preview.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await noHorizontalScroll()).toBe(true);

  await tab(page, "채팅").click();
  await expect(page.getByPlaceholder(/제품에 대해 알려주세요/)).toBeVisible();
});
