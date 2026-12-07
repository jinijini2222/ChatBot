import { expect, test } from "@playwright/test";
import { usageCostUsd } from "@/lib/claude";
import { checkCopy } from "@/lib/compliance";
import { demoCopy, demoPlan, demoReview } from "@/lib/demo";
import { applyEdit, buildDesign, type DesignNode, type FrameNode } from "@/lib/design";
import { demoGuideChat } from "@/lib/guideDemo";
import {
  addRequiredSections,
  applyChanges,
  applyGuideToTemplate,
  effectiveGuide,
  emptyContent,
  guideLogo,
  guideText,
  mergeContent,
  withGuideWords,
} from "@/lib/guides";
import { dropshotPromptWithDNA, gptPromptWithDNA, parsePrices } from "@/lib/images";
import { MIN_VIEWS, categoryRates, gradeOf, pickReferences, referenceText, summarize } from "@/lib/insights";
import { CATEGORIES, CHANNELS, getCategory, getChannel } from "@/lib/presets";
import { copySystemPrompt, planningSystemPrompt, reviewSystemPrompt } from "@/lib/prompts";
import { applyIssue, canApply, reviewDone, reviewSignature, setIssueStatus, toReview } from "@/lib/review";
import type { EditablePlan } from "@/lib/schemas";
import { TEMPLATES } from "@/lib/templates";

const DNA = {
  shape: "튜브형",
  colors: ["화이트", "민트"],
  material: "무광",
  logoAndLabel: "정면 세로 로고",
  packaging: "단상자",
  details: ["민트 캡"],
};

function samplePlan(): EditablePlan {
  const plan = demoPlan(getCategory("beauty"), getChannel("smartstore"), true);
  return {
    ...plan,
    sections: plan.sections.map((s, i) => ({ ...s, id: `s${i}`, copy: demoCopy(s.name, i) })),
  };
}

const texts = (node: DesignNode): string[] =>
  node.type === "text" ? [node.text] : node.type === "frame" ? node.children.flatMap(texts) : [];

test("위험 표현·자료 필요 표시를 찾음", () => {
  const result = checkCopy(
    { headline: "국내 최고 보습", subhead: "", body: "효과는 [자료 필요: 시험 결과] 참고", bullets: [] },
    getCategory("beauty"),
  );
  expect(result.risky).toContain("최고");
  expect(result.needsData).toHaveLength(1);
  expect(checkCopy({ headline: "촉촉한 보습", subhead: "", body: "", bullets: [] }, getCategory("beauty")).risky).toEqual([]);
});

test("시스템 프롬프트에 제품군·채널 톤·금지 표현이 들어감", () => {
  for (const ch of CHANNELS) {
    const p = planningSystemPrompt(getCategory("food"), ch);
    expect(p).toContain(ch.tone);
    expect(p).toContain(String(ch.width));
  }
  for (const cat of CATEGORIES) {
    const p = copySystemPrompt(cat, getChannel("coupang"));
    expect(p).toContain(cat.label);
    for (const w of cat.riskyWords) expect(p).toContain(w);
  }
});

test("이미지 프롬프트에 제품 DNA가 항상 붙음", () => {
  const gpt = gptPromptWithDNA("Hero shot", DNA, true);
  expect(gpt).toContain("Hero shot");
  expect(gpt).toContain("민트 캡");
  expect(gpt).toMatch(/Do not render any text/);
  expect(gpt).toMatch(/attached product photo/);
  expect(dropshotPromptWithDNA("메인 컷", DNA)).toContain("정면 세로 로고");
  expect(gptPromptWithDNA("Hero", null, false)).not.toContain("must match");
});

test("이미지 가격 설정 읽기", () => {
  expect(parsePrices("low=0.01,high=0.5")).toEqual({ low: 0.01, medium: 0.07, high: 0.5 });
  expect(parsePrices("이상한 값")).toEqual({ low: 0.02, medium: 0.07, high: 0.25 });
});

test("Claude 예상 비용 계산 (Opus 5.5: 입력 $4 · 출력 $20 · 캐시 읽기 $0.2 · 쓰기 $5 / 100만 토큰)", () => {
  const usd = usageCostUsd({
    input_tokens: 1_000_000,
    output_tokens: 100_000,
    cache_read_input_tokens: 1_000_000,
    cache_creation_input_tokens: 100_000,
  });
  expect(usd).toBeCloseTo(4 + 2 + 0.2 + 0.5, 6);
  expect(usageCostUsd(null)).toBe(0);
});

test("레이아웃 트리: 템플릿 5종 × 채널 폭, 섹션·레이어 이름", () => {
  const plan = samplePlan();
  for (const t of TEMPLATES) {
    for (const width of [860, 780]) {
      const root = buildDesign(plan, getCategory("beauty"), t, width);
      const sections = root.children as FrameNode[];
      expect(sections).toHaveLength(plan.sections.length + 1); // 타이틀 + 섹션
      expect(sections[1].name).toBe(`01_${plan.sections[0].name}`);
      expect(texts(root)).toContain(plan.sections[0].copy!.headline);
      // 글자 크기는 폭에 비례
      const title = sections[0].children[1];
      expect(title.type === "text" && title.size).toBe(Math.round(t.size.heroTitle * (width / 860)));
    }
  }
});

test("기획안이 없어도 제품군 기본 섹션으로 그림", () => {
  const root = buildDesign(null, getCategory("it"), TEMPLATES[0], 860);
  expect(root.children).toHaveLength(getCategory("it").sections.length);
});

test("미리보기 편집 반영 (제품명 · 카피 · 포인트 삭제)", () => {
  const plan = samplePlan();
  const id = plan.sections[2].id;
  expect(applyEdit(plan, { kind: "plan", field: "productName" }, "새 이름").productName).toBe("새 이름");
  expect(applyEdit(plan, { kind: "copy", sectionId: id, field: "headline" }, "새 헤드").sections[2].copy!.headline).toBe("새 헤드");
  const before = plan.sections[2].copy!.bullets.length;
  expect(before).toBeGreaterThan(0);
  expect(applyEdit(plan, { kind: "bullet", sectionId: id, index: 0 }, "").sections[2].copy!.bullets).toHaveLength(before - 1);
});

test("검수: 수정안 적용 · 못 찾으면 적용 안 함 · 포인트 · 완료 판정", () => {
  const plan = samplePlan();
  const out = demoReview(plan, getCategory("beauty"));
  const review = toReview(plan, out);
  const withReview: EditablePlan = { ...plan, review };
  expect(reviewDone(withReview)).toBe(false);

  const risky = review.issues.find((i) => i.type === "표시광고 위험")!;
  expect(risky.quote).toBe("최고의");
  expect(canApply(withReview, risky)).toBe(true);
  const applied = applyIssue(withReview, risky)!;
  expect(applied.sections[1].copy!.headline).toContain("든든한 보습");
  // 이미 바뀐 문구는 다시 적용하지 않음
  expect(applyIssue(applied, risky)).toBeNull();

  const done = setIssueStatus(applied, risky.id, "applied");
  expect(reviewDone(done)).toBe(true);
  expect(reviewSignature(done)).not.toBe(review.signature);

  // 포인트(bullets) 안의 문구
  const bulletPlan: EditablePlan = {
    ...plan,
    sections: plan.sections.map((s, i) => (i === 2 ? { ...s, copy: { ...s.copy!, bullets: ["가볍게", "무조건 촉촉", "끈적임 적음"] } } : s)),
  };
  const bulletIssue = { ...risky, sectionId: "s2", field: "bullets" as const, quote: "무조건 ", suggestion: "" };
  expect(applyIssue(bulletPlan, bulletIssue)!.sections[2].copy!.bullets).toEqual(["가볍게", "촉촉", "끈적임 적음"]);

  // 이미지·없는 섹션은 적용 대상 아님
  expect(canApply(withReview, { ...risky, field: "image" })).toBe(false);
  expect(toReview(plan, { summary: "", issues: [{ ...out.issues[0], sectionId: "없음" }] }).issues).toHaveLength(0);
});

test("검수 프롬프트: 제품군 위험 표현과 채널 포함", () => {
  const p = reviewSystemPrompt(getCategory("food"), getChannel("coupang"));
  expect(p).toContain("식품");
  expect(p).toContain("쿠팡");
  for (const w of getCategory("food").riskyWords.slice(0, 3)) expect(p).toContain(w);
});

test("PSD 글꼴 이름: 굵기 → Pretendard 포스트스크립트 이름", async () => {
  const { psdFontName } = await import("@/lib/psdExport");
  expect([300, 400, 500, 600, 700, 800, 900].map(psdFontName)).toEqual([
    "Pretendard-Light",
    "Pretendard-Regular",
    "Pretendard-Medium",
    "Pretendard-SemiBold",
    "Pretendard-Bold",
    "Pretendard-ExtraBold",
    "Pretendard-Black",
  ]);
});

test("채널 규격으로 나누기: 섹션 경계 우선 · 긴 섹션은 글자 사이 · 없으면 그냥 자름", async () => {
  const { planSlices, jpegSize, CHANNEL_SPECS } = await import("@/lib/channelSpecs");
  // 섹션 경계가 있으면 그 자리에서
  expect(planSlices(5000, 3000, [0, 1200, 2600, 4100], [])).toEqual([
    [0, 2600],
    [2600, 5000],
  ]);
  // 섹션 하나가 4000px: 글자 블록을 가로지르지 않는 가장 아래 빈 곳
  const blocks = [
    { top: 100, bottom: 200 },
    { top: 2500, bottom: 3200 }, // 최대 높이(3000)를 가로지르는 이미지
    { top: 3300, bottom: 3400 },
  ];
  const s = planSlices(4000, 3000, [0], blocks);
  expect(s[0]).toEqual([0, 2500]);
  for (const [, end] of s.slice(0, -1)) expect(blocks.some((b) => b.top < end && end < b.bottom)).toBe(false);
  // 빈 곳이 전혀 없으면 최대 높이에서
  expect(planSlices(7000, 3000, [0], [{ top: 0, bottom: 7000 }])).toEqual([
    [0, 3000],
    [3000, 6000],
    [6000, 7000],
  ]);
  // 모든 조각이 최대 높이 이하, 끊김 없이 이어짐
  const many = planSlices(9928, 2000, [0, 466, 2093, 3400, 5100], [{ top: 900, bottom: 1950 }]);
  many.forEach(([a, b], i) => {
    expect(b - a).toBeLessThanOrEqual(2000);
    if (i) expect(a).toBe(many[i - 1][1]);
  });
  expect(many.at(-1)![1]).toBe(9928);
  // 쿠팡은 가로 780
  expect(CHANNEL_SPECS.coupang.width).toBe(780);
  // JPEG 크기 읽기 (SOF0)
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x0b, 0xb8, 0x03, 0x0c, 3]);
  expect(jpegSize(jpg)).toEqual({ width: 780, height: 3000 });
});

test("구글 시트 행: 수식 막기 · 단계 표시 · 열기 링크 · 바뀐 값만 기록 · 전환율", async () => {
  const { cellText, statusRow, statusChanged, conversion } = await import("@/lib/sheetRows");
  expect(cellText("=IMPORTXML(\"x\")")).toBe("'=IMPORTXML(\"x\")");
  expect(cellText("+82 10")).toBe("'+82 10");
  expect(cellText("보습 크림")).toBe("보습 크림");
  const meta = {
    id: "p-abc123",
    title: "보습 크림",
    categoryId: "beauty",
    channelId: "coupang",
    templateId: "natural",
    createdAt: "2026-12-03T00:00:00.000Z",
    updatedAt: "2026-12-03T05:30:00.000Z",
    steps: { plan: true, copy: true, image: false, review: false },
    sectionCount: 8,
    costUsd: 0.4567,
  };
  const row = statusRow(meta, "https://app.example.com");
  expect(row.slice(0, 11)).toEqual(["p-abc123", "보습 크림", "화장품·뷰티", "쿠팡", "natural", "완료", "완료", "", "", 8, 0.46]);
  expect(row[11]).toBe("2026-12-03 09:00"); // 한국 시간
  expect(row[13]).toBe('=HYPERLINK("https://app.example.com/?project=p-abc123","열기")');
  expect(statusChanged(meta, { ...meta, updatedAt: "2026-12-04T00:00:00.000Z" })).toBe(false);
  expect(statusChanged(meta, { ...meta, costUsd: 0.4512 })).toBe(true);
  expect(statusChanged(meta, { ...meta, steps: { ...meta.steps, image: true } })).toBe(true);
  expect(statusChanged(null, meta)).toBe(true);
  expect(conversion({ views: 1000, orders: 25 })).toBe(2.5);
  expect(conversion({ views: 0, orders: 3 })).toBeNull();
});

test("성과 기반 개선: 기록 합산 · 제품군 평균 대비 등급 · 참고 페이지 고르기", async () => {
  const rec = (views: number | null, orders: number | null, date = "2026-12-01") => ({ views, orders, revenue: null, date });
  // 합산 · 조회/주문이 같이 있는 기록만 전환율에
  const s = summarize([rec(1000, 20), rec(500, 15, "2026-12-08"), rec(null, 5, "2026-12-03")])!;
  expect([s.views, s.orders, s.basisViews, s.basisOrders, s.conversion, s.records, s.lastDate]).toEqual([1500, 40, 1500, 35, 2.33, 3, "2026-12-08"]);
  expect(summarize([])).toBeNull();
  expect(summarize([rec(null, 3)])!.conversion).toBeNull();

  const item = (id: string, categoryId: string, views: number, orders: number) => ({ id, categoryId, perf: summarize([rec(views, orders)]) });
  const items = [
    item("a", "beauty", 1000, 50), // 5%
    item("b", "beauty", 1000, 22), // 2.2%
    item("c", "beauty", 1000, 5), // 0.5%
    item("d", "beauty", MIN_VIEWS - 1, 30), // 조회 부족 → 비교 제외
    item("e", "food", 1000, 40), // 혼자 → 등급 없음
    { id: "f", categoryId: "beauty", perf: null },
  ];
  const rates = categoryRates(items);
  expect(rates.get("beauty")).toEqual({ rate: 2.57, count: 3 });
  expect(rates.get("food")).toEqual({ rate: 4, count: 1 });
  expect(items.map((it) => gradeOf(it.perf, rates.get(it.categoryId)))).toEqual(["상위", "보통", "하위", null, null, null]);

  // 참고: 같은 제품군 · 평균 이상 · 주문 있음 · 자기 자신 제외 · 전환율 순
  expect(pickReferences(items, "beauty").map((r) => r.id)).toEqual(["a"]);
  expect(pickReferences(items, "beauty", "a")).toEqual([]);
  expect(pickReferences(items, "food").map((r) => r.id)).toEqual(["e"]);
  expect(pickReferences([item("z", "food", 1000, 0)], "food")).toEqual([]);

  const text = referenceText([
    { id: "a", title: "A", channelId: "coupang", conversion: 5, views: 1000, orders: 50, sections: [{ name: "인트로", headline: "촉촉함 그대로" }, { name: "구성" }] },
  ]);
  expect(text).toContain("전환율 5%");
  expect(text).toContain('1. 인트로 — "촉촉함 그대로"');
  expect(text).toContain("2. 구성");
  expect(text).not.toContain("A"); // 다른 제품의 이름은 넘기지 않음
});

test("디자인 가이드: 수정안 검증 · 브랜드/시리즈 병합 · 템플릿 적용", () => {
  // 수정안: 범위·형식 검사, 목록 추가/빼기, 중복 무시
  const { content, applied, rejected } = applyChanges(emptyContent(), [
    { field: "colors.accent", op: "set", value: "#ABC" },
    { field: "colors.bg", op: "set", value: "연두" },
    { field: "visual.sizeScale", op: "set", value: "3" },
    { field: "visual.headlineWeight", op: "set", value: "700" },
    { field: "visual.align", op: "set", value: "right" },
    { field: "voice.avoid", op: "add", value: "최저가" },
    { field: "voice.avoid", op: "add", value: "최저가" },
    { field: "sections.required", op: "add", value: "브랜드 스토리" },
  ]);
  expect(content.visual.colors.accent).toBe("#aabbcc");
  expect(content.visual.headlineWeight).toBe(700);
  expect(content.voice.avoid).toEqual(["최저가"]);
  expect(applied.length).toBeGreaterThanOrEqual(4);
  expect(rejected.map((r) => r.change.field).sort()).toEqual(["colors.bg", "visual.align", "visual.sizeScale", "voice.avoid"]); // 중복 추가도 알려 줌
  const removed = applyChanges(content, [{ field: "voice.avoid", op: "remove", value: "최저가" }]).content;
  expect(removed.voice.avoid).toEqual([]);

  // 시리즈: 비워 둔 값은 브랜드를 따르고, 목록은 합침
  const brand = { ...emptyContent(), visual: { colors: { accent: "#111111", bg: "#fafafa" }, align: "left" as const } };
  brand.voice.avoid = ["최저가"];
  const series = { ...emptyContent(), visual: { colors: { accent: "#c0392b" } } };
  series.voice.avoid = ["가성비"];
  const merged = mergeContent(brand, series);
  expect(merged.visual.colors).toMatchObject({ accent: "#c0392b", bg: "#fafafa" });
  expect(merged.visual.align).toBe("left");
  expect(merged.voice.avoid).toEqual(["최저가", "가성비"]);
  const guides = [
    { id: "g-brand", kind: "brand" as const, name: "B", content: brand },
    { id: "g-series", kind: "series" as const, brandId: "g-brand", name: "S", content: series },
  ];
  expect(effectiveGuide(guides, "g-series")?.label).toBe("B › S");
  expect(effectiveGuide(guides, "g-none")).toBeNull();

  // 템플릿에 덮어쓰기: 색 · 정렬 · 글자 크기 배율 · 모서리
  const t = TEMPLATES[0];
  const g = { ...merged, visual: { ...merged.visual, sizeScale: 1.1, imageRadius: 12 } };
  const out = applyGuideToTemplate(t, g);
  expect(out.colors.accent).toBe("#c0392b");
  expect(out.colors.text).toBe(t.colors.text);
  expect(out.align).toBe("left");
  expect(out.size.headline).toBe(Math.round(t.size.headline * 1.1));
  expect(out.imageBleed).toBe(false);
  expect(applyGuideToTemplate(t, null)).toBe(t);

  // 로고 · 금지어 · 프롬프트 블록
  expect(guideLogo(g)).toBeNull();
  expect(guideLogo({ ...g, imagery: { ...g.imagery, logoImageId: "logo-abc123" } })).toEqual({ imageId: "logo-abc123", width: 160 });
  expect(guideLogo({ ...g, imagery: { ...g.imagery, logoImageId: "logo-abc123", logoPosition: "none" } })).toBeNull();
  expect(withGuideWords(getCategory("living"), g).riskyWords).toContain("가성비");
  expect(guideText(g, "B › S", "copy")).toContain("가성비");
  expect(guideText(emptyContent(), "빈 가이드", "plan")).toBe("");

  // 꼭 넣을 섹션: 없는 것만 끝에 더함
  const req = { ...emptyContent(), sections: { required: ["브랜드 스토리", "인트로"] } };
  const base = [{ id: "a", name: "인트로", goal: "", keyMessage: "", materials: [] as string[] }];
  const withReq = addRequiredSections(base, req, (name, i) => ({ id: `n${i}`, name, goal: "", keyMessage: "", materials: [] }));
  expect(withReq.map((s) => s.name)).toEqual(["인트로", "브랜드 스토리"]);
});

test("디자인 가이드 데모 챗봇: 색 · 금지어 · 섹션 · 정렬", () => {
  expect(demoGuideChat("포인트 색을 #1a3d7c로").changes).toEqual([expect.objectContaining({ field: "colors.accent", value: "#1a3d7c" })]);
  expect(demoGuideChat("배경은 #ffffff").changes[0].field).toBe("colors.bg");
  expect(demoGuideChat('금지어에 "최저가", "무조건" 추가').changes.map((c) => [c.field, c.value])).toEqual([
    ["voice.avoid", "최저가"],
    ["voice.avoid", "무조건"],
  ]);
  expect(demoGuideChat('꼭 넣을 섹션 "브랜드 스토리"').changes[0].field).toBe("sections.required");
  expect(demoGuideChat("왼쪽 정렬로 해 줘").changes[0]).toMatchObject({ field: "visual.align", value: "left" });
  expect(demoGuideChat("안녕").changes).toEqual([]);
});

test("기획전: 준비된 기획·카피 붙여 넣기 → 섹션·카피로 나눔 (비용 0)", async () => {
  const { preparedPlan, skipCopy, PROMO_SECTIONS, promoCategory, categoryFor } = await import("@/lib/promo");
  const { getChannel } = await import("@/lib/presets");
  const channel = getChannel("smartstore");
  const text = `기획전명: 여름 쿨 세일
기간: 7/1 ~ 7/7
타겟: 20~30대

# 메인 배너
여름 맞이 최대 50%
단 7일

# 혜택·쿠폰
헤드: 5천 원 쿠폰
- 1인 1회
- 중복 불가
본문: 3만 원 이상 구매 시`;
  const p = preparedPlan(text, { skipCopy: true, channel, makeId: (i) => `x${i}` });
  expect(p.productName).toBe("여름 쿨 세일");
  expect(p.oneLiner).toBe("7/1 ~ 7/7");
  expect(p.target).toBe("20~30대");
  expect(p.skipped).toEqual({ plan: true, copy: true });
  expect(p.sections.map((s) => [s.id, s.name])).toEqual([["x0", "메인 배너"], ["x1", "혜택·쿠폰"]]);
  expect(p.sections[0].copy).toEqual({ headline: "여름 맞이 최대 50%", subhead: "단 7일", body: "", bullets: [] });
  expect(p.sections[1].copy).toEqual({ headline: "5천 원 쿠폰", subhead: "", body: "3만 원 이상 구매 시", bullets: ["1인 1회", "중복 불가"] });

  // 기획만 건너뛰기: 카피는 비워 두고 내용은 핵심 메시지로 (카피는 챗봇이 씀)
  const planOnly = preparedPlan(text, { skipCopy: false, channel });
  expect(planOnly.skipped).toEqual({ plan: true });
  expect(planOnly.sections.every((s) => !s.copy)).toBe(true);
  expect(planOnly.sections[0].keyMessage).toBe("여름 맞이 최대 50% / 단 7일");

  // 제목 줄이 없으면 빈 줄로 나눈 덩어리를 기본 섹션 순서대로 · 비우면 기본 틀
  const loose = preparedPlan("첫 화면 문구\n\n두 번째 덩어리", { skipCopy: true, channel });
  expect(loose.sections.map((s) => s.name)).toEqual(PROMO_SECTIONS.slice(0, 2));
  expect(preparedPlan("", { skipCopy: false, channel }).sections.map((s) => s.name)).toEqual(PROMO_SECTIONS);

  // 카피만 건너뛰기: 이미 쓴 카피는 그대로, 빈 섹션엔 빈 칸
  const skipped = skipCopy({ ...planOnly, sections: planOnly.sections.map((s, i) => (i === 0 ? { ...s, copy: { headline: "쓴 카피", subhead: "", body: "", bullets: [] } } : s)) });
  expect(skipped.skipped).toEqual({ plan: true, copy: true });
  expect(skipped.sections[0].copy?.headline).toBe("쓴 카피");
  expect(skipped.sections[1].copy).toBeTruthy();

  // 기획전용 제품군: 섹션 흐름·금지어
  const { getCategory } = await import("@/lib/presets");
  expect(promoCategory(getCategory("beauty")).sections).toEqual(PROMO_SECTIONS);
  expect(promoCategory(getCategory("beauty")).riskyWords).toEqual(expect.arrayContaining(["치료", "역대 최저가"]));
  expect(categoryFor("detail", getCategory("beauty")).sections).toEqual(getCategory("beauty").sections);

  // 시트 링크·제목: 기획전은 /promo 로 열림
  const { statusRow } = await import("@/lib/sheetRows");
  const row = statusRow(
    { id: "p-promo1", kind: "promo", title: "여름 쿨 세일", categoryId: "beauty", channelId: "smartstore", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", steps: { plan: true, copy: true, image: false }, sectionCount: 2 },
    "https://app.example.com",
  );
  expect(row[1]).toBe("[기획전] 여름 쿨 세일");
  expect(row[13]).toContain("https://app.example.com/promo?project=p-promo1");
});

test("이미지 프롬프트 15단계: 설계 → 구조화 프롬프트 · 빈 칸 생략 · 지식 베이스가 지침에 들어감", async () => {
  const { briefToPrompt, emptyBrief, BRIEF_FIELDS } = await import("@/lib/images");
  const { imageSystemPrompt } = await import("@/lib/prompts");
  const { getCategory, getChannel } = await import("@/lib/presets");
  expect(BRIEF_FIELDS).toHaveLength(16);
  const prompt = briefToPrompt(
    { ...emptyBrief(), purpose: "첫 화면", concept: "미니멀", subject: "제품 중앙", camera: "85mm 정면", preserve: ["로고 위치"], exclude: ["글자", "워터마크"], output: "상단 여백" },
    "landscape",
  );
  expect(prompt).toBe(
    "[제작 목적 및 콘셉트]\n첫 화면 미니멀\n\n[핵심 피사체]\n제품 중앙\n\n[카메라]\n85mm 정면\n\n[표현 품질 및 제약]\n유지: 로고 위치. 제외: 글자, 워터마크.\n\n[출력]\n가로 3:2. 상단 여백",
  );
  expect(prompt).not.toContain("[행동]");
  const sys = imageSystemPrompt(getCategory("beauty"), getChannel("smartstore"));
  for (const word of ["15단계", "Purpose", "Three-quarter View", "최종 품질 검수 체크리스트", "제품 DNA"]) expect(sys).toContain(word);
  // 같은 조합이면 지침이 똑같아 캐시됨
  expect(imageSystemPrompt(getCategory("beauty"), getChannel("smartstore"))).toBe(sys);
});
