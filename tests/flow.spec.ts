import { expect, test } from "@playwright/test";
import { openTab, pickSetting, pngSize, runFullFlow, tab } from "./helpers";

// 제품군 6종 × 채널 4종을 골고루 섞어 처음부터 끝까지 확인합니다.
const CASES = [
  { category: "it", channel: "smartstore", width: 860 },
  { category: "appliance", channel: "coupang", width: 780 },
  { category: "beauty", channel: "ownmall", width: 860 },
  { category: "food", channel: "openmarket", width: 860 },
  { category: "living", channel: "coupang", width: 780 },
  { category: "fashion", channel: "smartstore", width: 860 },
];

for (const c of CASES) {
  test(`전체 흐름: ${c.category} · ${c.channel}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => void d.accept());
    await page.goto("/");
    await pickSetting(page, c.category, c.channel);

    await runFullFlow(page);
    await expect(page.locator("header ol")).toContainText("이미지 ✓");

    // 미리보기: 채널 폭 그대로 그리고, 생성한 이미지가 들어감
    await tab(page, "미리보기").click();
    const pageEl = page.locator("[data-detail-page]");
    await expect(pageEl).toBeVisible();
    expect(await pageEl.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(c.width);
    await expect(pageEl.locator("img").first()).toBeVisible();

    // 템플릿을 바꿔도 내용 유지
    const headline = await pageEl.getByLabel("헤드카피").first().innerText();
    await page.getByRole("button", { name: /^프리미엄/ }).click();
    await expect(pageEl.getByLabel("헤드카피").first()).toHaveText(headline);

    // PNG 저장: 채널 폭
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PNG 전체 1장" }).click()]);
    const file = await download.path();
    const { readFile } = await import("node:fs/promises");
    expect(pngSize(await readFile(file!)).width).toBe(c.width);

    // 피그마 파일: 레이아웃 트리와 이미지가 들어 있음
    const [figma] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "피그마로 내보내기" }).click()]);
    const json = JSON.parse(await readFile((await figma.path())!, "utf8"));
    expect(json.kind).toBe("detail-page-chatbot");
    expect(json.width).toBe(c.width);
    expect(JSON.stringify(json.root)).toContain('"image":{"data"');

    expect(errors).toEqual([]);
  });
}

test("미리보기에서 고친 글자가 카피 탭에 반영됨", async ({ page }) => {
  await page.goto("/");
  await runFullFlow(page, { photo: false });
  await tab(page, "미리보기").click();
  const headline = page.locator("[data-detail-page]").getByLabel("헤드카피").first();
  await headline.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("바로 고친 헤드카피");
  await page.keyboard.press("Enter");
  await tab(page, "카피").click();
  await expect(page.getByLabel("헤드카피").first()).toHaveValue("바로 고친 헤드카피");
});

test("위험 표현 경고와 고친 뒤 사라짐", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("크림");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await tab(page, "카피").click();
  await page.getByRole("button", { name: /전체 카피 만들기/ }).click();
  await expect(page.getByText("⚠ 최고")).toBeVisible();
  await page.getByLabel("헤드카피").nth(1).fill("피부가 먼저 아는 촉촉함");
  await expect(page.getByText("⚠ 최고")).toHaveCount(0);
});

test("이미지 프롬프트: 15단계 설계 보기 · 칸을 고치면 최종 프롬프트가 다시 만들어짐", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("테스트 제품");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.getByText("섹션 구성안")).toBeVisible();
  await openTab(page, "이미지", page.getByRole("button", { name: /이미지 기획하기/ }));
  await page.getByRole("button", { name: /이미지 기획하기/ }).click();

  await page.getByRole("button", { name: "프롬프트 설계 보기" }).first().click();
  const panel = page.locator("[data-prompt-panel]").first();
  await expect(panel.locator("[data-brief] textarea")).toHaveCount(16);
  await expect(panel.getByLabel("07 카메라")).toHaveValue(/85mm/);
  await expect(panel.locator("[data-assumptions]")).toBeVisible();
  const final = panel.locator("[data-final-prompt]");
  await expect(final).toHaveValue(/\[제작 목적 및 콘셉트\]/);
  await expect(final).toHaveValue(/\[출력\]\n세로 2:3/);

  // 칸을 고치면 최종 프롬프트에 바로 반영
  await panel.getByLabel("08 조명").fill("오른쪽 위에서 들어오는 강한 직사광, 선명한 그림자");
  await expect(final).toHaveValue(/오른쪽 위에서 들어오는 강한 직사광/);
  // 비율을 바꾸면 출력 항목도
  await page.getByLabel("비율").first().selectOption("square");
  await expect(final).toHaveValue(/정사각 1:1/);
});

test("섹션별 프롬프트 다시 만들기: 그 섹션만 · 요청 반영 · 만든 이미지는 그대로", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("테스트 제품");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.getByText("섹션 구성안")).toBeVisible();
  await openTab(page, "이미지", page.getByRole("button", { name: /이미지 기획하기/ }));
  await page.getByRole("button", { name: /이미지 기획하기/ }).click();

  // 첫 섹션 이미지를 먼저 만들어 둠
  await page.getByRole("button", { name: "✨ GPT Image로 생성" }).first().click();
  await expect(page.getByRole("button", { name: "↻ GPT Image로 다시 생성" }).first()).toBeVisible({ timeout: 30_000 });

  const concepts = page.getByLabel("연출 설명");
  const second = await concepts.nth(1).inputValue();
  await page.getByRole("button", { name: "↻ 프롬프트 다시 만들기" }).first().click();
  await page.getByLabel("프롬프트 요청").fill("더 따뜻한 오후 햇살");
  await page.getByRole("button", { name: "다시 만들기", exact: true }).click();

  await expect(concepts.first()).toHaveValue(/다시 만든 데모/);
  await expect(concepts.nth(1)).toHaveValue(second);
  // 만든 이미지는 그대로
  await expect(page.getByRole("button", { name: "↻ GPT Image로 다시 생성" }).first()).toBeVisible();
  await page.getByRole("button", { name: "프롬프트 설계 보기" }).first().click();
  await expect(page.locator("[data-assumptions]").first()).toContainText("요청 반영: 더 따뜻한 오후 햇살");
});
