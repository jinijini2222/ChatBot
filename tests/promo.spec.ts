import { expect, test } from "@playwright/test";
import { openTab } from "./helpers";

// 기획전: 상세페이지와 따로 (챗봇·작업·작업 목록) · 준비된 기획·카피로 단계 건너뛰기

test("기획전: 상세페이지와 분리 · 준비된 기획·카피로 건너뛰기 · 작업 목록도 따로", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());

  // 상세페이지에서 대화 하나 남겨 두기
  await page.goto("/");
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("상세페이지 제품 이야기");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);

  // 기획전으로 이동: 기획전 챗봇 인사 · 상세페이지 대화는 안 보임
  await page.getByRole("navigation", { name: "작업 종류" }).getByRole("link", { name: "기획전" }).click();
  await expect(page).toHaveURL(/\/promo$/);
  await expect(page.getByText(/기획전 페이지를 함께 만들어 볼게요/)).toBeVisible();
  await expect(page.getByText("상세페이지 제품 이야기")).toHaveCount(0);

  // 기획전 챗봇(데모): 혜택을 물어봄
  await page.getByPlaceholder(/기획전에 대해 알려주세요/).fill("여름 쿨 세일, 7/1~7/7");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/이번 기획전의 혜택/)).toBeVisible();

  // 준비된 기획·카피로 시작 → 1·2단계 건너뜀
  await page.getByRole("button", { name: "⏭️ 준비된 기획·카피로 시작" }).click();
  await page.getByLabel("준비된 기획·카피").fill(`기획전명: 여름 쿨 세일
기간: 7/1 ~ 7/7

# 메인 배너
여름 맞이 최대 50%
단 7일

# 유의사항
- 일부 상품 제외
- 중복 할인 불가`);
  await page.getByRole("button", { name: "기획·카피 건너뛰고 시작" }).click();
  await expect(page.getByText("1기획 건너뜀")).toBeVisible();
  await expect(page.getByText("2카피 건너뜀")).toBeVisible();
  await expect(page.locator("[data-note-by=planner]", { hasText: "준비된 기획·카피로 만들었어요" })).toBeVisible();

  // 카피 탭에 붙여 넣은 문구 그대로
  await openTab(page, "카피", page.locator('input[value="여름 맞이 최대 50%"], textarea').first());
  const values = await page.locator("input, textarea").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(values).toContain("여름 맞이 최대 50%");
  expect(values.join("\n")).toContain("중복 할인 불가");

  // 미리보기에도 반영
  await openTab(page, "미리보기", page.getByText("여름 맞이 최대 50%").first());

  // 서버 저장: 기획전 작업은 기획전 목록에만
  await expect(page.getByText("서버에 저장됨")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "작업 목록" }).click();
  const promoList = page.getByRole("dialog", { name: "작업 목록" });
  await expect(promoList.getByRole("heading", { name: "기획전 작업 목록" })).toBeVisible();
  await expect(promoList.getByText("여름 쿨 세일", { exact: true }).first()).toBeVisible();
  await promoList.getByRole("button", { name: "닫기" }).click();

  // 상세페이지로 돌아가면 상세페이지 대화가 그대로 · 목록에 기획전 작업 없음
  await page.getByRole("navigation", { name: "작업 종류" }).getByRole("link", { name: "상세페이지" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("상세페이지 제품 이야기")).toBeVisible();
  await expect(page.getByText("1기획 건너뜀")).toHaveCount(0);
  await page.getByRole("button", { name: "작업 목록" }).click();
  const detailList = page.getByRole("dialog", { name: "작업 목록" });
  await expect(detailList.getByText(/불러오는 중/)).toHaveCount(0);
  await expect(detailList.getByText("여름 쿨 세일", { exact: true })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("기획전: 기획은 챗봇으로, 카피만 건너뛰기", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/promo");
  await page.getByRole("button", { name: "새 작업" }).click();
  await page.getByPlaceholder(/기획전에 대해 알려주세요/).fill("가을 기획전");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.getByText("섹션 구성안")).toBeVisible();
  // 기획전 기본 섹션 흐름
  const names = await page.locator("input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(names).toEqual(expect.arrayContaining(["메인 배너", "혜택·쿠폰", "유의사항"]));

  await openTab(page, "카피", page.getByRole("button", { name: "⏭️ 카피 건너뛰기" }));
  await page.getByRole("button", { name: "⏭️ 카피 건너뛰기" }).click();
  await expect(page.getByText("2카피 건너뜀")).toBeVisible();
  await expect(page.getByText("1기획 ✓")).toBeVisible();
  await expect(page.getByRole("button", { name: "⏭️ 카피 건너뛰기" })).toHaveCount(0);
});
