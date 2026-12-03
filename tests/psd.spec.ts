import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { readPsd, type Layer } from "ag-psd";
import { pickSetting, pngSize, runFullFlow, tab } from "./helpers";

function walk(layers: Layer[] = [], out: Layer[] = []): Layer[] {
  for (const l of layers) {
    out.push(l);
    walk(l.children, out);
  }
  return out;
}

for (const c of [
  { category: "beauty", channel: "smartstore", width: 860, ratio: 1 },
  { category: "it", channel: "coupang", width: 780, ratio: 2 },
]) {
  test(`PSD 내보내기: ${c.category} · ${c.channel} · ${c.ratio}배`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => void d.accept());
    await page.goto("/");
    await pickSetting(page, c.category, c.channel);
    await runFullFlow(page);

    await tab(page, "미리보기").click();
    const detail = page.locator("[data-detail-page]");
    await expect(detail).toBeVisible();
    await page.getByLabel("저장 해상도").selectOption(String(c.ratio));
    const sections = await detail.locator("[data-export-section]").evaluateAll((els) =>
      els.map((e) => (e as HTMLElement).dataset.exportSection),
    );
    const headline = (await page.locator('[data-detail-page] p[aria-label="헤드카피"]').first().innerText()).trim();
    const height = await detail.evaluate((el) => (el as HTMLElement).offsetHeight);
    if (c.ratio > 1) expect(height * c.ratio, "16384px를 넘는 긴 페이지로 확인").toBeGreaterThan(16384);

    if (c.ratio > 1) {
      // 2배 PNG도 16384px를 넘는 긴 페이지를 줄이지 않고 그대로 저장
      const [png] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PNG 전체 1장" }).click()]);
      const size = pngSize(readFileSync((await png.path())!));
      expect(size).toEqual({ width: c.width * c.ratio, height: height * c.ratio });
    }

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 90_000 }),
      page.getByRole("button", { name: "포토샵(PSD)" }).click(),
    ]);
    // (헤드리스 크롬은 한글 파일 이름을 "download"로 저장해 이름은 확인하지 않음)
    const psd = readPsd(readFileSync((await download.path())!), {
      skipLayerImageData: true,
      skipCompositeImageData: true,
      skipThumbnail: true,
    });

    expect(psd.width).toBe(c.width * c.ratio);
    expect(psd.height).toBe(height * c.ratio);
    // 섹션마다 폴더
    const groups = (psd.children ?? []).filter((l) => l.children);
    expect(groups.map((g) => g.name)).toEqual(sections);

    const all = walk(psd.children);
    const texts = all.filter((l) => l.text);
    expect(texts.length).toBeGreaterThan(sections.length);
    const head = texts.find((l) => l.text!.text.replace(/\r/g, "\n").trim() === headline);
    expect(head, "헤드카피 텍스트 레이어").toBeTruthy();
    expect(head!.text!.style?.font?.name).toMatch(/^Pretendard-/);
    expect(head!.text!.style?.fontSize).toBeGreaterThan(10 * c.ratio);
    // 레이어가 페이지 안에 있음
    for (const l of all.filter((x) => !x.children)) {
      expect(l.left! >= 0 && l.top! >= 0 && l.right! <= psd.width + 1 && l.bottom! <= psd.height + 1, l.name).toBe(true);
    }
    // 데모 이미지가 이미지 레이어로 들어감
    expect(all.some((l) => !l.text && !l.children && /이미지/.test(l.name ?? "") && !/자리표시/.test(l.name ?? ""))).toBe(true);
    expect(errors).toEqual([]);
  });
}
