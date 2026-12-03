import { expect, test } from "@playwright/test";
import { pickSetting, runFullFlow, tab } from "./helpers";

test("검수: 문제 찾기 → 수정안 적용 → 되돌리기 → 다시 검수", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await pickSetting(page, "beauty", "smartstore");
  await runFullFlow(page);

  await tab(page, /^검수/).click();
  await page.getByRole("button", { name: /검수하기/ }).click();
  await expect(page.getByText(/검수했어요: 고칠 곳/)).toBeVisible();
  await expect(page.locator("header ol")).not.toContainText("검수 ✓");

  // 위험 표현: 수정안이 채워져 있고 바로 적용 가능
  const risky = page.locator("[data-review-issue]", { hasText: "표시광고 위험" }).first();
  await expect(risky).toContainText("최고의");
  await expect(risky.getByLabel("수정안")).toHaveValue("든든한");
  await risky.getByRole("button", { name: "수정안 적용" }).click();
  await expect(page.locator("header ol")).toContainText("검수 ✓");

  // 카피에 반영됨
  await tab(page, "카피").click();
  await expect(page.getByLabel("헤드카피").nth(1)).toHaveValue(/든든한 보습/);

  // 되돌리기
  await tab(page, /^검수/).click();
  await page.getByLabel("적용·넘긴 항목도 보기").check();
  const applied = page.locator("[data-review-issue]", { hasText: "적용함" });
  await applied.getByRole("button", { name: "되돌리기" }).click();
  await expect(page.locator("header ol")).not.toContainText("검수 ✓");
  await tab(page, "카피").click();
  await expect(page.getByLabel("헤드카피").nth(1)).toHaveValue(/최고의 보습/);

  // 자료 필요: 실제 자료를 직접 넣어 적용
  await tab(page, /^검수/).click();
  const data = page.locator("[data-review-issue]", { hasText: "근거 없는 수치" }).first();
  await data.getByLabel("수정안").fill("8시간 보습 지속 시험 결과");
  await data.getByRole("button", { name: "수정안 적용" }).click();

  // 이미지 문제는 이미지 탭으로 안내, '괜찮음'으로 넘기기
  const image = page.locator("[data-review-issue]", { hasText: "카피·이미지 불일치" }).first();
  await expect(image.getByRole("button", { name: "이미지 탭에서 고치기" })).toBeVisible();
  await image.getByRole("button", { name: "괜찮음" }).click();

  // 모두 적용 후 다시 검수하면 위험 표현이 사라짐
  await page.getByRole("button", { name: /모두 적용/ }).click();
  await page.getByRole("button", { name: "다시 검수" }).click();
  await expect(page.getByText(/검수했어요/).last()).toBeVisible();
  await expect(page.locator("[data-review-issue]", { hasText: "표시광고 위험" })).toHaveCount(0);
  await expect(page.locator("header ol")).toContainText("검수 ✓");

  // 내보내기 전 경고에 남은 '꼭 고치기'가 없음
  await tab(page, "미리보기").click();
  await expect(page.getByText(/검수 '꼭 고치기'/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
