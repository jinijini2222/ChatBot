import { expect, test } from "@playwright/test";
import { usageCostUsd } from "@/lib/claude";
import { checkCopy } from "@/lib/compliance";
import { demoCopy, demoPlan, demoReview } from "@/lib/demo";
import { applyEdit, buildDesign, type DesignNode, type FrameNode } from "@/lib/design";
import { dropshotPromptWithDNA, gptPromptWithDNA, parsePrices } from "@/lib/images";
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
