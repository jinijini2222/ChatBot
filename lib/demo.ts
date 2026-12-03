import type { Category, Channel } from "./presets";
import type { Aspect, EditablePlan, Improvement, ProductDNA, ReviewOutput, SectionCopy, SectionImage } from "./schemas";
import type { Grade, PerfSummary, ReferenceDigest } from "./insights";
import { checkCopy } from "./compliance";

// API 키가 없을 때 쓰는 데모 응답. 실제 대화 흐름(질문 → 요약 → 섹션 구성안)을 흉내 냅니다.
export function demoReply(turn: number, category: Category, channel: Channel): string {
  const steps = [
    `안녕하세요! **${category.label}** 상세페이지를 **${channel.label}**용으로 함께 기획해 볼게요.\n\n먼저 **제품명**과 제품을 **한 줄로 소개**해 주시겠어요?`,
    `좋아요. 이 제품의 **핵심 특징 2~3가지**와, 비슷한 제품과 비교해 **가장 다른 점**은 무엇인가요?`,
    `감사합니다. 이 제품을 **주로 사는 고객**은 누구인가요? (연령대, 상황, 고민 등)\n\n그리고 **가격대와 구성**(단품/세트, 증정품)도 알려주세요.`,
    `마지막으로, 이 제품군에서 꼭 필요한 정보예요: **${category.mustAsk.join(", ")}**.\n\n아는 것만 알려주셔도 괜찮아요. 없는 자료는 [자료 필요]로 표시해 둘게요.`,
    `정리해 봤어요.\n\n### 정보 요약\n- 제품명: (입력하신 내용)\n- 핵심 특징: (입력하신 내용)\n- 타겟: (입력하신 내용)\n- 인증·수치: [자료 필요: 시험성적서 또는 인증서]\n\n### 섹션 구성안\n${category.sections
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n")}\n\n오른쪽 미리보기에 구성안을 반영했어요. 순서를 바꾸거나 빼고 싶은 섹션이 있나요?\n\n> 지금은 **데모 모드**예요. Claude API 키를 넣으면 입력하신 내용으로 실제 기획안을 만들어요.`,
  ];
  return steps[Math.min(turn, steps.length - 1)];
}

/** 데모 응답을 글자 단위로 흘려보내 실제 스트리밍처럼 보이게 합니다. */
export function demoStream(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const chunks = text.match(/.{1,4}/gsu) ?? [text];
  let i = 0;
  return new ReadableStream({
    async pull(controller) {
      if (i >= chunks.length) {
        controller.close();
        return;
      }
      await new Promise((r) => setTimeout(r, 15));
      controller.enqueue(encoder.encode(chunks[i++]));
    },
  });
}

// ---- 첨부 자료·기획안 데모 데이터 ----

export const DEMO_DNA: ProductDNA = {
  shape: "원통형 튜브 용기, 손바닥 크기(약 50ml), 둥근 플립캡",
  colors: ["화이트 용기", "민트 그린 캡", "네이비 로고"],
  material: "무광 플라스틱 튜브, 부드러운 마감",
  logoAndLabel: "정면 중앙 세로 로고, 하단에 용량 표기",
  packaging: "단상자 없음, 튜브 단품",
  details: ["캡 색상은 민트 그린 유지", "로고는 세로 방향", "튜브 끝 접합부 주름"],
};

export function demoImageSummary(): string {
  return "화이트 튜브형 용기에 민트 캡이 달린 크림 제품입니다. 정면에 세로 로고가 있고, 깨끗하고 산뜻한 이미지입니다. (데모 분석 결과)";
}

export function demoDocSummary(name: string): { summary: string; facts: { label: string; value: string }[] } {
  return {
    summary: `${name} 문서에서 제품 사양을 정리했어요. (데모 분석 결과 — 실제 내용은 Claude API 키를 넣으면 분석됩니다)`,
    facts: [
      { label: "용량", value: "[자료 필요: 문서 확인]" },
      { label: "인증", value: "[자료 필요: 문서 확인]" },
    ],
  };
}

export function demoPlan(category: Category, channel: Channel, hasDNA: boolean): EditablePlan {
  return {
    productName: "(대화에서 입력한 제품명)",
    oneLiner: "(제품 한 줄 소개 — 데모)",
    usps: ["(핵심 특징 1)", "(핵심 특징 2)", "(차별점)"],
    target: "(타겟 고객)",
    priceAndOptions: "[자료 필요: 가격·구성]",
    tone: channel.tone,
    facts: [{ label: "인증·시험", value: "[자료 필요: 시험성적서]" }],
    productDNA: hasDNA ? DEMO_DNA : null,
    sections: category.sections.map((name, i) => ({
      id: `s${i + 1}`,
      name,
      goal: `${name} 섹션에서 고객이 얻을 정보 (데모)`,
      keyMessage: `${name} 핵심 메시지 초안 (데모)`,
      materials: i === 0 ? ["제품 대표 컷"] : [],
    })),
    missing: ["시험성적서 또는 인증서", "실사용 후기 (출처 포함)", "가격·구성 정보"],
  };
}

// ---- ② 카피 데모 데이터 ----

export function demoCopy(name: string, index: number, variant = 0): SectionCopy {
  const tag = variant ? ` (데모 대안 ${variant})` : " (데모)";
  if (index === 1) {
    // 금지어 경고·자료 필요 표시가 어떻게 보이는지 보여주는 예시
    return {
      headline: `피부가 먼저 아는 최고의 보습${tag}`,
      subhead: "건조함이 신경 쓰이는 날에도 하루 종일 편안하게",
      body: "가볍게 스며드는 젤 크림이 수분을 채워줘요. 보습 지속 시간은 [자료 필요: 보습 지속 시험 결과] 기준으로 안내할게요.",
      bullets: [],
    };
  }
  return {
    headline: `${name} 헤드카피${tag}`,
    subhead: `${name} 섹션을 받쳐주는 소제목 예시`,
    body: "API 키를 넣으면 기획안의 핵심 메시지와 자료를 바탕으로 실제 카피가 만들어져요. 특징을 고객 혜택으로 풀어 씁니다.",
    bullets: index % 3 === 2 ? ["포인트 1", "포인트 2", "포인트 3"] : [],
  };
}

const DEMO_SHOTS: { shotType: SectionImage["shotType"]; aspect: Aspect; concept: string; gpt: string; drop: string }[] = [
  {
    shotType: "연출 컷",
    aspect: "portrait",
    concept: "밝은 대리석 위에 제품을 세우고 아침 햇살이 비스듬히 들어오는 메인 컷.",
    gpt: "Hero shot of the product standing on a white marble surface, soft morning sunlight from the left, gentle shadows, clean minimal background, eye-level camera, 85mm lens look.",
    drop: "흰 대리석 위에 제품을 세우고, 왼쪽에서 부드러운 아침 햇살이 들어오는 깔끔한 메인 연출 컷. 눈높이 시점.",
  },
  {
    shotType: "디테일 컷",
    aspect: "square",
    concept: "제품 질감이 보이도록 가까이 찍은 클로즈업 컷.",
    gpt: "Macro close-up of the product texture and surface finish, shallow depth of field, soft diffused studio light, neutral beige background.",
    drop: "제품 표면 질감이 잘 보이는 접사 클로즈업. 배경은 부드러운 베이지, 얕은 심도.",
  },
  {
    shotType: "사용 장면",
    aspect: "landscape",
    concept: "아침 욕실 선반 위, 손이 제품을 집어 드는 생활 장면.",
    gpt: "Lifestyle scene in a bright bathroom in the morning, a hand reaching for the product on a wooden shelf, natural window light, cozy and fresh mood.",
    drop: "밝은 아침 욕실, 나무 선반 위 제품을 손으로 집어 드는 생활 장면. 자연광, 산뜻한 분위기.",
  },
  {
    shotType: "이미지 없음",
    aspect: "square",
    concept: "표와 텍스트 위주 섹션이라 이미지를 넣지 않습니다.",
    gpt: "",
    drop: "",
  },
];

/** 데모용 섹션별 이미지 기획 */
export function demoImagePlan(plan: EditablePlan, hasReference: boolean): Record<string, SectionImage> {
  return Object.fromEntries(
    plan.sections.map((s, i) => {
      const shot = DEMO_SHOTS[i % DEMO_SHOTS.length];
      return [
        s.id,
        {
          shotType: shot.shotType,
          concept: shot.concept,
          gptPrompt: shot.gpt,
          dropshotPrompt: shot.drop,
          useReference: hasReference && shot.shotType !== "이미지 없음",
          aspect: shot.aspect,
        },
      ];
    }),
  );
}

/** 데모용 자리표시 이미지 (SVG data URL) */
export function demoImageSvg(aspect: Aspect, label: string): string {
  const [w, h] = aspect === "portrait" ? [1024, 1536] : aspect === "landscape" ? [1536, 1024] : [1024, 1024];
  const hue = Math.floor(Math.random() * 360);
  const safe = label.replace(/[<>&"]/g, "").slice(0, 30);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,88%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},40%,72%)"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<rect x="${w / 2 - 110}" y="${h / 2 - 190}" width="220" height="330" rx="36" fill="white" opacity="0.85"/>
<rect x="${w / 2 - 60}" y="${h / 2 - 250}" width="120" height="70" rx="14" fill="hsl(${hue},35%,55%)"/>
<text x="50%" y="${h - 90}" text-anchor="middle" font-family="sans-serif" font-size="44" fill="rgba(0,0,0,0.55)">DEMO · ${safe}</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

// ---- ⑤ 검수 데모 데이터 ----

/** 데모용 안전한 대체 표현 (실제 검수는 문맥에 맞춰 Claude가 고침) */
const DEMO_SAFE: Record<string, string> = {
  "최고의": "든든한",
  최고: "추천",
  "100%": "꼼꼼하게",
  무조건: "꼭",
  완벽한: "꼼꼼한",
  완벽: "꼼꼼",
  "국내 1위": "많은 분이 찾는",
  최저가: "합리적인 가격",
};

export function demoReview(plan: EditablePlan, category: Category): ReviewOutput {
  const issues: ReviewOutput["issues"] = [];
  const fields = ["headline", "subhead", "body"] as const;
  for (const s of plan.sections) {
    if (!s.copy) continue;
    const { risky, needsData } = checkCopy(s.copy, category);
    for (const word of risky) {
      const field = fields.find((f) => s.copy![f].toLowerCase().includes(word.toLowerCase())) ?? "bullets";
      const text = field === "bullets" ? s.copy.bullets.join(" ") : s.copy[field];
      const quote = text.includes(`${word}의`) ? `${word}의` : word;
      issues.push({
        sectionId: s.id,
        field,
        type: "표시광고 위험",
        severity: "high",
        quote,
        reason: `"${word}"은(는) 객관적 근거 없이 쓰면 부당한 표시·광고로 볼 수 있어요. (데모 검수)`,
        suggestion: DEMO_SAFE[quote] ?? DEMO_SAFE[word] ?? "",
      });
    }
    for (const what of needsData) {
      const field = fields.find((f) => s.copy![f].includes("[자료 필요")) ?? "bullets";
      const text = field === "bullets" ? s.copy.bullets.join(" ") : s.copy[field];
      const quote = text.match(/\[자료 필요[^\]]*\]/)?.[0] ?? "[자료 필요]";
      issues.push({
        sectionId: s.id,
        field,
        type: "근거 없는 수치",
        severity: "medium",
        quote,
        reason: `${what}가 아직 없어요. 자료를 받으면 실제 수치로 채우고, 없으면 문장을 빼 주세요. (데모 검수)`,
        suggestion: "",
      });
    }
  }
  const demoImage = plan.sections.find((s) => s.image?.source === "demo");
  if (demoImage) {
    issues.push({
      sectionId: demoImage.id,
      field: "image",
      type: "카피·이미지 불일치",
      severity: "low",
      quote: "",
      reason: "데모 이미지가 들어가 있어요. 실제 이미지로 바꾸면 카피와 맞는지 다시 검수해 주세요. (데모 검수)",
      suggestion: "",
    });
  }
  return {
    summary: issues.length
      ? `데모 검수: 고칠 곳 ${issues.length}개를 찾았어요. API 키를 넣으면 Claude가 표시광고·근거·이미지 일치·맞춤법을 정밀하게 검수해요.`
      : "데모 검수: 기본 목록으로는 문제를 찾지 못했어요.",
    issues,
  };
}

// ---- 성과 기반 개선 데모 ----

export function demoImprove(
  sections: { name: string; copy?: SectionCopy }[],
  perf: PerfSummary,
  grade: Grade | null,
  categoryRate: number | null,
  reference: ReferenceDigest | null,
): Improvement {
  const items: Improvement["items"] = [];
  const first = sections[0];
  if (first) {
    items.push({
      section: first.name,
      problem: "첫 화면 헤드카피가 고객이 얻는 혜택을 바로 말하지 않으면 스크롤 전에 이탈할 수 있어요.",
      suggestion: `헤드카피를 고객의 고민 + 해결 한 줄로 바꿔 보세요.${first.copy?.headline ? ` (지금: "${first.copy.headline}")` : ""}`,
    });
  }
  const missing = sections.filter((s) => s.copy && JSON.stringify(s.copy).includes("[자료 필요"));
  if (missing.length) {
    items.push({
      section: missing[0].name,
      problem: "[자료 필요] 표시가 남아 있어 신뢰 근거가 비어 있어요.",
      suggestion: "시험성적서·인증서·실사용 후기를 받아 실제 내용으로 채우거나, 문장을 빼 주세요.",
    });
  }
  if (reference) {
    const names = reference.sections.map((s) => s.name).slice(0, 5).join(" → ");
    items.push({
      section: "전체",
      problem: `같은 제품군에서 전환율 ${reference.conversion}%였던 "${reference.title}"과 섹션 흐름이 달라요.`,
      suggestion: `참고 페이지의 앞부분 흐름(${names})을 비교해 보고, 구매를 망설이게 하는 정보를 앞쪽으로 당겨 보세요.`,
    });
  }
  items.push({
    section: "전체",
    problem: "가격·구성·배송 안내가 아래쪽에만 있으면 구매 결정이 늦어질 수 있어요.",
    suggestion: "인트로 바로 아래에 구성·혜택 요약 섹션을 넣어 보세요.",
  });
  const vs = categoryRate !== null && grade ? ` 같은 제품군 평균 ${categoryRate}% 대비 ${grade}이에요.` : "";
  return {
    summary: `데모 진단: 전환율 ${perf.conversion ?? "–"}% (조회 ${perf.views.toLocaleString("ko-KR")} · 주문 ${perf.orders.toLocaleString("ko-KR")}).${vs} API 키를 넣으면 Claude가 카피와 성과를 읽고 구체적으로 제안해요.`,
    items,
  };
}
