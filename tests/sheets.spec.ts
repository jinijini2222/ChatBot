import { expect, test, type Page } from "@playwright/test";
import { pickSetting, tab } from "./helpers";

const MOCK = "http://localhost:3202";

async function sheet(page: Page, title: string): Promise<string[][]> {
  const res = await page.request.get(`${MOCK}/__state`);
  return ((await res.json()).sheets[title] ?? []) as string[][];
}
const projectId = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("dp-workspace-v1") ?? "{}").projectId as string);

test("구글 시트: 작업현황 자동 기록 · 성과 기록 · 시트 링크로 작업 열기", async ({ page, browser }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await pickSetting(page, "beauty", "smartstore");
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("=수식처럼 보이는 제품");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await expect(page.getByText("서버에 저장됨")).toBeVisible({ timeout: 15_000 });
  const id = await projectId(page);

  // 1) 첫 저장 → 작업현황에 한 줄 (머리글 + 수식 막기)
  await expect.poll(async () => (await sheet(page, "작업현황")).filter((r) => r[0] === id).length, { timeout: 15_000 }).toBe(1);
  let rows = await sheet(page, "작업현황");
  expect(rows[0].slice(0, 3)).toEqual(["작업 ID", "제품명", "제품군"]);
  let row = rows.find((r) => r[0] === id)!;
  expect(row[1]).toBe("'=수식처럼 보이는 제품");
  expect(row[2]).toBe("화장품·뷰티");
  expect(row[3]).toBe("스마트스토어");
  expect(row[5]).toBe(""); // 기획 아직
  expect(row[13]).toContain(`/?project=${id}`);

  // 2) 기획안 → 같은 줄이 고쳐짐 (새 줄 아님)
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.getByText("섹션 구성안")).toBeVisible();
  await expect
    .poll(async () => (await sheet(page, "작업현황")).find((r) => r[0] === id)?.[5], { timeout: 15_000 })
    .toBe("완료");
  rows = await sheet(page, "작업현황");
  expect(rows.filter((r) => r[0] === id)).toHaveLength(1);
  row = rows.find((r) => r[0] === id)!;
  expect(row[1]).toBe("(대화에서 입력한 제품명)");
  expect(Number(row[9])).toBeGreaterThan(0);

  // 3) 작업 목록 → 시트 열기 링크 · 성과 기록
  await page.getByRole("button", { name: "작업 목록" }).click();
  await expect(page.getByRole("link", { name: /구글 시트 열기/ })).toHaveAttribute("href", /docs\.google\.com\/spreadsheets\/d\/test-sheet/);
  const card = page.locator("[role=dialog] .rounded-xl", { hasText: "지금 작업" });
  await card.getByRole("button", { name: "성과" }).click();
  const perf = card.locator("[data-performance]");
  await perf.getByLabel("주문수").fill("-3");
  await perf.getByRole("button", { name: "기록하기" }).click();
  await expect(perf.getByText("0 이상의 숫자만")).toBeVisible();

  await perf.getByLabel("기록일").fill("2026-12-01");
  await perf.getByLabel("조회수").fill("1000");
  await perf.getByLabel("주문수").fill("25");
  await perf.getByLabel("매출(원)").fill("1,250,000");
  await perf.getByLabel("기간·메모").fill("출시 첫 주");
  await perf.getByRole("button", { name: "기록하기" }).click();
  await expect(perf.getByText("구글 시트 '성과기록'에도 넣었어요")).toBeVisible();
  await expect(perf.locator("tbody tr").first()).toContainText("2.50%");
  await expect(perf.locator("tbody tr").first()).toContainText("1,250,000");

  const perfRows = await sheet(page, "성과기록");
  expect(perfRows[0][0]).toBe("기록일");
  const p = perfRows.find((r) => r[1] === id)!;
  expect(p.slice(0, 9)).toEqual(["2026-12-01", id, "(대화에서 입력한 제품명)", "스마트스토어", "출시 첫 주", 1000, 25, 2.5, 1250000]);

  // 4) 시트의 "열기" 링크: 다른 브라우저에서 바로 그 작업
  const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page2 = await other.newPage();
  await page2.goto(`/?project=${id}`);
  await expect(page2.locator("header ol")).toContainText("기획 ✓");
  await expect(page2.locator("[data-detail-page]")).toBeVisible();
  expect(new URL(page2.url()).search).toBe("");
  await tab(page2, "기획안").click();
  await expect(page2.getByText("섹션 구성안")).toBeVisible();
  await other.close();
});
