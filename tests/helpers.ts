import { expect, type Locator, type Page } from "@playwright/test";

/** 테스트용 제품 사진 (PNG) */
export async function productPhoto(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 800;
    const x = c.getContext("2d")!;
    x.fillStyle = "#e8f4f2";
    x.fillRect(0, 0, 600, 800);
    x.fillStyle = "#ffffff";
    x.fillRect(200, 250, 200, 400);
    x.fillStyle = "#77cccc";
    x.fillRect(230, 180, 140, 80);
    return c.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(b64, "base64");
}

export const tab = (page: Page, name: RegExp | string) =>
  page.locator("button:visible", { hasText: typeof name === "string" ? new RegExp(`^${name}$`) : name });

/**
 * 탭을 누르고 그 탭의 내용이 보일 때까지 확인합니다.
 * (CI에서 다른 테스트와 동시에 돌 때 탭 클릭이 반영되지 않아 멈춘 적이 있어, 안 보이면 다시 누름)
 */
export async function openTab(page: Page, name: RegExp | string, content: Locator) {
  await expect(async () => {
    await tab(page, name).click();
    await expect(content).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
}

export async function pickSetting(page: Page, category: string, channel: string) {
  await page.getByLabel("제품군").selectOption(category);
  await page.getByLabel("판매 채널").selectOption(channel);
}

/** 사진 첨부 → 대화 → 기획안 → 카피 → 이미지 기획·생성까지 */
export async function runFullFlow(page: Page, opts: { photo?: boolean } = {}) {
  if (opts.photo !== false) {
    await page.locator('input[type=file][accept*=".pdf"]').setInputFiles({
      name: "product.png",
      mimeType: "image/png",
      buffer: await productPhoto(page),
    });
    await expect(page.getByText(/분석 완료/)).toBeVisible();
  }

  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("테스트 제품입니다");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "전송" })).toBeDisabled();
  await expect(page.getByText("입력 중…")).toHaveCount(0);

  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.getByText("섹션 구성안")).toBeVisible();

  await openTab(page, "카피", page.getByRole("button", { name: /전체 카피 만들기/ }));
  await page.getByRole("button", { name: /전체 카피 만들기/ }).click();
  await expect(page.getByLabel("헤드카피").first()).toBeVisible();

  await openTab(page, "이미지", page.getByRole("button", { name: /이미지 기획하기/ }));
  await page.getByRole("button", { name: /이미지 기획하기/ }).click();
  const generate = page.getByRole("button", { name: /빈 섹션 \d+개 생성/ });
  await expect(generate).toBeVisible();
  await generate.click();
  await expect(page.getByRole("button", { name: /빈 섹션 0개 생성/ })).toBeVisible({ timeout: 60_000 });
}

/** PNG 파일 머리말에서 가로·세로 픽셀 */
export function pngSize(buf: Buffer) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
