import { expect, test } from "@playwright/test";
import { openTab, pickSetting } from "./helpers";

// 디자인 가이드: 브랜드 · 시리즈 만들기 → 챗봇 수정안 적용 → 직접 편집 → 기록 되돌리기 → 상세페이지 자동 적용
// (다른 테스트와 겹치지 않게 "리빙" 제품군 사용, 데모 모드)

const run = Date.now().toString(36);
const BRAND = `가이드테스트 브랜드 ${run}`;
const SERIES = `시리즈 ${run}`;
const created: string[] = [];

test.afterAll(async ({ request }) => {
  const list = await (await request.get("/api/guides")).json();
  for (const g of list.guides ?? []) if (g.name === BRAND) await request.delete(`/api/guides/${g.id}`);
  for (const id of created) await request.delete(`/api/projects/${id}`);
});

test("디자인 가이드: 챗봇·직접 편집·기록, 작업에 자동 적용", async ({ page }) => {
  test.setTimeout(120_000);
  const answers = [BRAND, SERIES];
  page.on("dialog", (d) => void (d.type() === "prompt" ? d.accept(answers.shift()) : d.accept()));

  await page.goto("/");
  await pickSetting(page, "living", "smartstore");
  await page.getByRole("button", { name: "디자인 가이드 열기" }).click();
  const dialog = page.getByRole("dialog", { name: "디자인 가이드" });

  // 1) 브랜드 → 그 아래 시리즈
  await dialog.getByRole("button", { name: "+ 브랜드" }).click();
  await expect(dialog.locator("[data-guide-title]")).toHaveText(BRAND);
  await dialog.getByRole("button", { name: "+ 시리즈" }).click();
  await expect(dialog.locator("[data-guide-title]")).toHaveText(`${BRAND} › ${SERIES}`);

  // 2) 브랜드 가이드를 챗봇으로: 수정안 확인 → 적용
  await dialog.getByRole("navigation", { name: "가이드 목록" }).getByRole("button", { name: BRAND }).click();
  await expect(dialog.locator("[data-guide-title]")).toHaveText(BRAND);
  const chat = dialog.locator("[data-guide-chat]");
  const say = async (text: string) => {
    await chat.getByPlaceholder("가이드를 어떻게 고칠까요?").fill(text);
    await chat.getByRole("button", { name: "보내기" }).click();
  };
  await say('금지어에 "가성비" 추가해 줘');
  let proposal = chat.locator("[data-proposal]").last();
  await expect(proposal).toContainText("쓰지 않을 표현");
  await expect(proposal).toContainText("가성비");
  await proposal.getByRole("button", { name: /적용/ }).click();
  await expect(proposal).toContainText("적용했어요");

  await say('꼭 넣을 섹션에 "브랜드 스토리" 추가');
  proposal = chat.locator("[data-proposal]").last();
  await expect(proposal).toContainText("브랜드 스토리");
  await proposal.getByRole("button", { name: "취소" }).click();
  await expect(proposal).toContainText("취소했어요");
  await say('꼭 넣을 섹션에 "브랜드 스토리" 추가');
  await chat.locator("[data-proposal]").last().getByRole("button", { name: /적용/ }).click();
  await expect(chat.locator("[data-proposal]").last()).toContainText("적용했어요");

  // 3) 직접 편집: 첫 화면 배경색
  await dialog.getByRole("button", { name: "직접 편집" }).click();
  const editor = dialog.locator("[data-guide-editor]");
  await expect(editor.getByLabel("쓰지 않을 표현", { exact: false }).first()).toHaveValue("가성비");
  await editor.getByRole("textbox", { name: "첫 화면 배경 색", exact: true }).fill("#112233");
  await editor.getByRole("textbox", { name: "첫 화면 배경 색", exact: true }).blur();
  await editor.getByRole("button", { name: "저장" }).click();
  await expect(editor).toContainText("저장했어요");

  // 4) 시리즈는 브랜드 값을 물려받고, 자기 값만 덮어씀 (포인트 색)
  await dialog.getByRole("navigation", { name: "가이드 목록" }).getByRole("button", { name: SERIES }).click();
  await expect(dialog.locator("[data-guide-title]")).toHaveText(`${BRAND} › ${SERIES}`);
  await dialog.getByRole("button", { name: "💬 챗봇" }).click();
  await say("포인트 색을 #c0392b로");
  await chat.locator("[data-proposal]").last().getByRole("button", { name: /적용/ }).click();
  await expect(chat.locator("[data-proposal]").last()).toContainText("적용했어요");

  // 5) 기록: 브랜드에서 "브랜드 스토리" 추가 전으로 되돌렸다가 다시 앞으로
  await dialog.getByRole("navigation", { name: "가이드 목록" }).getByRole("button", { name: BRAND }).click();
  await dialog.getByRole("button", { name: /^기록/ }).click();
  const history = dialog.locator("[data-guide-history]");
  const versions = history.locator("[data-guide-version]");
  await expect(versions).toHaveCount(3);
  await versions.filter({ hasText: "브랜드 스토리" }).getByRole("button", { name: "이 내용으로 되돌리기" }).click();
  await expect(versions).toHaveCount(4);
  await expect(versions.first()).toContainText("내용으로 되돌림");
  // 되돌린 것도 다시 되돌릴 수 있음
  await versions.first().getByRole("button", { name: "이 내용으로 되돌리기" }).click();
  await expect(versions).toHaveCount(5);
  await dialog.getByRole("button", { name: "닫기" }).click();

  // 6) 작업에서 시리즈 가이드 고르기 → 기획안에 꼭 넣을 섹션 · 상세페이지에 색 · 카피 금지어 경고
  const select = page.getByLabel("디자인 가이드", { exact: true });
  await select.selectOption({ label: `　${BRAND} › ${SERIES}` });
  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("원목 사이드 테이블");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  // 가이드의 "꼭 넣을 섹션"이 기획안 섹션 이름에 들어감
  await expect(async () => {
    const names = await page.locator("input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    expect(names).toContain("브랜드 스토리");
  }).toPass({ timeout: 10_000 });

  await openTab(page, "미리보기", page.locator("[data-guide-applied]"));
  await expect(page.locator("[data-guide-applied]")).toContainText(`${BRAND} › ${SERIES}`);
  const hero = page.locator('[data-detail-page] [data-export-section="00_타이틀"]');
  await expect(hero).toHaveCSS("background-color", "rgb(17, 34, 51)");

  // 스타일 템플릿 옆에서 브랜드 · 시리즈 바꾸기
  const picker = page.locator("[data-guide-picker]");
  await expect(picker.getByLabel("브랜드")).toHaveValue(/^g-/);
  await picker.getByLabel("시리즈").selectOption({ label: "시리즈 전체 (브랜드 기본)" });
  await expect(page.locator("[data-guide-applied]")).not.toContainText(SERIES);
  await expect(hero).toHaveCSS("background-color", "rgb(17, 34, 51)"); // 브랜드 값
  await picker.getByLabel("시리즈").selectOption({ label: SERIES });
  await expect(page.locator("[data-guide-applied]")).toContainText(`${BRAND} › ${SERIES}`);
  await expect(page.getByLabel("디자인 가이드", { exact: true })).toHaveValue(await picker.getByLabel("시리즈").inputValue());

  await openTab(page, "카피", page.getByRole("button", { name: /전체 카피 만들기/ }));
  await page.getByRole("button", { name: /전체 카피 만들기/ }).click();
  const risky = page.getByText(/^위험 표현 \d+건$/);
  await expect(risky).toBeVisible();
  const before = Number((await risky.textContent())!.match(/\d+/)![0]);
  // 가이드 금지어("가성비")도 위험 표현으로 잡힘
  await page.getByLabel("헤드카피").first().fill("가성비 좋은 원목 테이블");
  await expect(risky).toHaveText(`위험 표현 ${before + 1}건`);

  // 작업에 가이드가 함께 저장됨
  await expect(page.getByText("서버에 저장됨")).toBeVisible({ timeout: 15_000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("dp-workspace-v1") ?? "{}"));
  created.push(saved.projectId);
  const state = await (await page.request.get(`/api/projects/${saved.projectId}`)).json();
  expect(state.guideId).toBe(saved.guideId);
  expect(saved.guideId).toMatch(/^g-/);
});

test("디자인 가이드 API: 검증", async ({ request }) => {
  // 시리즈는 있는 브랜드 아래에만
  expect((await request.post("/api/guides", { data: { kind: "series", name: "고아", brandId: "g-nope000000000" } })).status()).toBe(400);
  const res = await request.post("/api/guides", { data: { kind: "brand", name: `${BRAND} API` } });
  expect(res.ok()).toBeTruthy();
  const { id } = await res.json();
  try {
    // 범위 밖 값·잘못된 색은 거절, 맞는 것만 적용
    const patch = await request.patch(`/api/guides/${id}`, {
      data: {
        changes: [
          { field: "visual.sizeScale", op: "set", value: "9" },
          { field: "colors.accent", op: "set", value: "파랑" },
          { field: "voice.avoid", op: "add", value: "최저가" },
        ],
      },
    });
    expect(patch.ok()).toBeTruthy();
    const body = await patch.json();
    expect(body.guide.content.voice.avoid).toEqual(["최저가"]);
    expect(body.rejected).toHaveLength(2);
    // 하나도 적용할 수 없으면 400
    const bad = await request.patch(`/api/guides/${id}`, { data: { changes: [{ field: "nope", op: "set", value: "x" }] } });
    expect(bad.status()).toBe(400);
    // 경로 조작 막기
    expect((await request.get(`/api/guides/..%2Fprojects`)).status()).toBeGreaterThanOrEqual(400);
  } finally {
    await request.delete(`/api/guides/${id}`);
  }
});

test("상세페이지 팀: 회의실 · 단계별 담당 캐릭터", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page.getByRole("button", { name: "새 작업" }).click();
  const room = page.locator("[data-team-room]");
  await expect(room).toBeVisible();
  for (const name of ["몽이", "나비", "토리", "곰곰", "삐삐"]) await expect(room.getByText(name, { exact: true })).toBeVisible();
  await expect(room.getByRole("img", { name: /회의실/ })).toHaveJSProperty("complete", true);
  expect(await room.getByRole("img", { name: /회의실/ }).evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("원목 도마");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(page.locator('[data-note-by="planner"]').last()).toContainText("몽이 · 기획 팀장");
  await page.locator("button:visible", { hasText: /^카피$/ }).click();
  await page.getByRole("button", { name: /전체 카피 만들기/ }).click();
  await expect(page.locator('[data-note-by="copywriter"]').last()).toContainText("나비 · 카피라이터");
});

test("작은 회의실: 기획안 뒤에도 보이고, 말풍선이 뜨고, 클릭을 가리지 않고, 접으면 기억", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page.getByRole("button", { name: "새 작업" }).click();
  const dock = page.locator("[data-team-dock]");
  await expect(dock).toHaveCount(0); // 큰 회의실이 보이는 동안엔 숨김
  await expect(page.locator("[data-team-room] [data-team-bubble]")).toBeVisible({ timeout: 10_000 });

  await page.getByPlaceholder(/제품에 대해 알려주세요/).fill("원목 도마");
  await page.keyboard.press("Enter");
  await expect(page.getByText("입력 중…")).toHaveCount(0);
  await page.getByRole("button", { name: /기획안 만들기/ }).click();
  await expect(dock).toBeVisible();
  await expect(dock.getByRole("img", { name: /회의실/ })).toBeVisible();
  await expect(dock.locator("[data-team-bubble]")).toBeVisible({ timeout: 12_000 });
  // 그림 위는 클릭이 통과 (아래 화면을 가리지 않음)
  expect(await dock.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");

  await dock.getByRole("button", { name: "팀 회의실 접기" }).click();
  await expect(dock.getByRole("img", { name: /회의실/ })).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-team-dock]").getByRole("button", { name: "팀 회의실 펼치기" })).toBeVisible();
  await page.locator("[data-team-dock]").getByRole("button", { name: "팀 회의실 펼치기" }).click();
  await expect(page.locator("[data-team-dock]").getByRole("img", { name: /회의실/ })).toBeVisible();
});
