import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { jpegSize } from "@/lib/channelSpecs";
import { pickSetting, runFullFlow, tab } from "./helpers";

async function exportZip(page: Page, label: string) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    page.getByRole("button", { name: `${label} 업로드용 (zip)` }).click(),
  ]);
  const zip = await JSZip.loadAsync(readFileSync((await download.path())!));
  const names = Object.keys(zip.files).sort();
  const jpgs = await Promise.all(
    names.filter((n) => n.endsWith(".jpg")).map(async (n) => {
      const buf = await zip.files[n].async("uint8array");
      return { name: n, bytes: buf.length, ...jpegSize(buf)! };
    }),
  );
  return { names, jpgs, guide: await zip.files["업로드_순서.txt"].async("string") };
}

for (const c of [
  { category: "it", channel: "coupang", label: "쿠팡", width: 780, maxHeight: 3000, maxMB: 5 },
  { category: "food", channel: "openmarket", label: "기타 오픈마켓", width: 860, maxHeight: 2000, maxMB: 1 },
]) {
  test(`채널 업로드용: ${c.label} 규격으로 나누기`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => void d.accept());
    await page.goto("/");
    await pickSetting(page, c.category, c.channel);
    await runFullFlow(page);
    await tab(page, "미리보기").click();
    const height = await page.locator("[data-detail-page]").evaluate((el) => (el as HTMLElement).offsetHeight);
    await expect(page.getByText(`가로 ${c.width}px · 장당 세로 ${c.maxHeight.toLocaleString()}px · ${c.maxMB}MB 이하`)).toBeVisible();

    const { jpgs, guide } = await exportZip(page, c.label);
    expect(jpgs.length).toBeGreaterThanOrEqual(Math.ceil(height / c.maxHeight));
    for (const j of jpgs) {
      expect(j.width, j.name).toBe(c.width);
      expect(j.height, j.name).toBeLessThanOrEqual(c.maxHeight);
      expect(j.bytes, j.name).toBeLessThanOrEqual(c.maxMB * 1024 * 1024);
    }
    // 잘린 조각을 이으면 페이지 전체 높이
    expect(jpgs.reduce((n, j) => n + j.height, 0)).toBe(height);
    expect(guide).toContain(`${c.label} 상세페이지 업로드용 이미지`);
    expect(guide).toContain("1. ");
    await expect(page.getByText(new RegExp(`${jpgs.length}장으로 나눴어요`))).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("채널 규격 고치기: 가로 848 · 장당 1500px, 새로고침해도 기억", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await pickSetting(page, "beauty", "smartstore");
  await runFullFlow(page);
  await tab(page, "미리보기").click();
  await page.getByRole("button", { name: "규격 고치기" }).click();
  await page.getByLabel("가로 (px)").fill("848");
  await page.getByLabel("가로 (px)").press("Enter");
  await page.getByLabel("장당 세로 최대 (px)").fill("1500");
  await page.getByLabel("장당 세로 최대 (px)").press("Enter");
  await expect(page.getByText("가로 848px · 장당 세로 1,500px")).toBeVisible();

  const { jpgs } = await exportZip(page, "스마트스토어");
  for (const j of jpgs) {
    expect(j.width).toBe(848);
    expect(j.height).toBeLessThanOrEqual(1500);
  }

  await page.reload();
  await tab(page, "미리보기").click();
  await expect(page.getByText("가로 848px · 장당 세로 1,500px")).toBeVisible();
  await page.getByRole("button", { name: "규격 고치기" }).click();
  await page.getByRole("button", { name: "기본값" }).click();
  await expect(page.getByText("가로 860px · 장당 세로 3,000px")).toBeVisible();
});
