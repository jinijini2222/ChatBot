import { expect, test, type APIRequestContext } from "@playwright/test";
import { pickSetting } from "./helpers";

// 성과 기반 개선: 전환율 등급 · 잘 팔린 페이지 참고 · 개선 제안 (다른 테스트와 겹치지 않게 "가전" 제품군 사용)

const run = Date.now().toString(36);
const pages = [
  { key: "a", title: `참고테스트 잘팔림 ${run}`, views: 1000, orders: 90, headline: "소음 걱정 없는 밤" },
  { key: "b", title: `참고테스트 보통 ${run}`, views: 1000, orders: 30, headline: "보통 헤드카피" },
  { key: "c", title: `참고테스트 안팔림 ${run}`, views: 1000, orders: 5, headline: "안 팔린 헤드카피" },
].map((p) => ({ ...p, id: `ins-${run}-${p.key}` }));

async function seed(request: APIRequestContext) {
  for (const p of pages) {
    const state = {
      id: p.id,
      categoryId: "appliance",
      channelId: "coupang",
      messages: [{ role: "user", content: p.title }],
      context: [],
      plan: {
        productName: p.title,
        sections: [
          { id: "s1", name: "인트로", copy: { headline: p.headline, subhead: "소제목", body: "본문", bullets: [] } },
          { id: "s2", name: "구성·가격", copy: { headline: "한 번에 끝나는 구성", subhead: "소제목", body: "본문", bullets: [] } },
        ],
      },
    };
    expect((await request.put(`/api/projects/${p.id}`, { data: state })).ok()).toBeTruthy();
    const res = await request.post(`/api/projects/${p.id}/performance`, {
      data: { date: "2026-12-01", views: String(p.views), orders: String(p.orders), revenue: "", period: "" },
    });
    expect(res.ok()).toBeTruthy();
  }
}

test.afterAll(async ({ request }) => {
  for (const p of pages) await request.delete(`/api/projects/${p.id}`);
});

test("성과 기반 개선: 등급 · 잘 팔린 페이지 참고 기획 · 개선 제안", async ({ page, request }) => {
  page.on("dialog", (d) => void d.accept());
  await seed(request);

  // 1) 작업 목록 API: 같은 제품군 평균 대비 등급
  const list = await (await request.get("/api/projects")).json();
  const grade = (id: string) => list.projects.find((p: { id: string }) => p.id === id)?.grade;
  expect([grade(pages[0].id), grade(pages[2].id)]).toEqual(["상위", "하위"]);

  // 2) 새 작업: 잘 팔린 페이지가 참고 후보로 뜨고 기본으로 골라져 있음
  await page.goto("/");
  await pickSetting(page, "appliance", "coupang");
  const picker = page.locator("[data-references]");
  await expect(picker).toBeVisible({ timeout: 15_000 });
  await expect(picker.getByLabel(`${pages[0].title} 참고`)).toBeChecked();
  await expect(picker.getByText(pages[2].title)).toHaveCount(0); // 평균 아래는 후보 아님
  await picker.getByRole("button", { name: "구성 보기" }).first().click();
  await expect(picker.getByText(pages[0].headline)).toBeVisible();

  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("조용한 제습기");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await expect(picker.getByLabel(`${pages[0].title} 참고`)).toBeChecked();
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  const basedOn = page.locator("[data-based-on]");
  await expect(basedOn).toContainText(pages[0].title);
  await expect(basedOn).toContainText("전환율 9%");

  // 3) 작업 목록: 전환율 배지 · 전환율 순 정렬
  await page.getByRole("button", { name: "작업 목록" }).click();
  const dialog = page.locator("[role=dialog]");
  await dialog.getByLabel("정렬").selectOption("conversion");
  const titles = await dialog.locator("p.truncate").allTextContents();
  const order = pages.map((p) => titles.indexOf(p.title));
  expect(order.every((i) => i >= 0)).toBeTruthy();
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  const cardOf = (title: string) => dialog.locator(".rounded-xl", { hasText: title });
  await expect(cardOf(pages[0].title).locator("[data-perf-badge]")).toHaveText("전환율 9% · 상위");
  await expect(cardOf(pages[2].title).locator("[data-perf-badge]")).toHaveText("전환율 0.5% · 하위");

  // 4) 안 팔린 페이지: 성과 → 평균 대비 하위 → 개선 제안 (잘 팔린 페이지와 비교)
  const weak = cardOf(pages[2].title);
  await weak.getByRole("button", { name: "성과" }).click();
  const overview = weak.locator("[data-overview]");
  await expect(overview).toContainText("전환율 0.5%");
  await expect(overview).toContainText("하위");
  await overview.getByRole("button", { name: /개선 제안 받기/ }).click();
  const improvement = overview.locator("[data-improvement]");
  await expect(improvement).toContainText("안 팔린 헤드카피");
  await expect(improvement).toContainText(pages[0].title);
  await improvement.getByRole("button", { name: "이 작업 열어서 고치기" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("[data-detail-page]")).toContainText(pages[2].headline);
});

test("개선 제안: 성과 기록이 없으면 안내", async ({ request }) => {
  const id = `ins-${run}-empty`;
  await request.put(`/api/projects/${id}`, {
    data: { id, categoryId: "appliance", channelId: "coupang", messages: [], context: [], plan: { sections: [{ name: "인트로" }] } },
  });
  const res = await request.post(`/api/projects/${id}/improve`);
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toContain("먼저 기록");
  expect((await request.post(`/api/projects/../improve`)).status()).toBeGreaterThanOrEqual(400);
  await request.delete(`/api/projects/${id}`);
});
