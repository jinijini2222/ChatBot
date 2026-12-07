import type { Category, Channel } from "./presets";
import type { Aspect, EditablePlan, ImageBrief, Improvement, ProductDNA, ReviewOutput, SectionCopy, SectionImage } from "./schemas";
import { briefToPrompt, emptyBrief } from "./images";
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

const DEMO_EXCLUDE = ["이미지 안의 글자·문구·숫자", "워터마크", "제품 형태 왜곡", "피사체 복제"];
const brief = (b: Partial<ImageBrief>): ImageBrief => ({ ...emptyBrief(), exclude: DEMO_EXCLUDE, ...b });

const DEMO_SHOTS: { shotType: SectionImage["shotType"]; aspect: Aspect; concept: string; brief: ImageBrief }[] = [
  {
    shotType: "연출 컷",
    aspect: "portrait",
    concept: "밝은 대리석 위에 제품을 세우고 아침 햇살이 비스듬히 들어오는 메인 컷. (데모)",
    brief: brief({
      purpose: "상세페이지 첫 화면. 제품이 바로 눈에 들어오고, 상단에 헤드카피를 얹을 여백이 필요하다.",
      concept: "프리미엄 미니멀, 자연광 상업 제품 사진.",
      subject: "제품 1개가 화면 중앙 하단에 정면을 향해 서 있다. 라벨이 정면으로 보인다.",
      environment: "흰 대리석 상판과 웜 아이보리 벽. 소품은 마른 유칼립투스 한 가지만 왼쪽 뒤에 흐리게.",
      composition: "중앙 대칭. 제품 높이는 화면의 약 45%, 상단 약 25%는 비워 카피 여백으로 둔다.",
      camera: "제품 높이의 아이레벨 정면, 85mm 표준 망원 표현, f/5.6 수준으로 제품 전체 선명.",
      lighting: "화면 왼쪽 45도에서 들어오는 부드러운 아침 확산광, 오른쪽 약한 반사판. 제품 아래 자연스러운 접지 그림자.",
      color: "웜 미니멀 팔레트 (#F3EFE8, #D8CAB9) 위에 제품 본래 색 유지. 낮은 채도, 부드러운 대비.",
      material: "대리석의 은은한 결과 제품 표면의 무광 질감이 구분되게.",
      atmosphere: "맑고 정돈된 아침, 깨끗하고 차분한 느낌.",
      rendering: "고급 상업 제품 사진, 실사. 라벨 경계와 캡 마감이 선명하게.",
      preserve: ["제품 형태·비율·색상", "라벨·로고 위치"],
      output: "배경은 위아래로 여유 있게, 제품이 잘리지 않게.",
    }),
  },
  {
    shotType: "디테일 컷",
    aspect: "square",
    concept: "제품 질감이 보이도록 가까이 찍은 클로즈업 컷. (데모)",
    brief: brief({
      purpose: "제형·표면 질감을 보여 주는 디테일 섹션.",
      concept: "매크로 디테일, 클린 스튜디오.",
      subject: "제품 입구와 표면 일부를 화면 가득 크게. 내용물 한 방울이 입구에 맺혀 있다.",
      environment: "부드러운 베이지 단색 배경.",
      composition: "제품 일부가 화면의 약 70%를 차지하는 클로즈업, 오른쪽 아래로 대각선 배치.",
      camera: "45도 위에서 내려다보는 100mm 매크로 표현, 얕은 심도(f/2.8)로 입구에 초점.",
      lighting: "위쪽 큰 소프트박스의 확산광, 표면에 길고 부드러운 하이라이트 한 줄.",
      color: "베이지 배경과 제품 본래 색, 따뜻한 색온도.",
      material: "제형의 투명도·윤기와 용기의 무광 마감이 대비되게.",
      atmosphere: "섬세하고 깨끗한 느낌.",
      rendering: "실사 매크로 사진, 미세 질감 선명.",
      preserve: ["제품 색상과 입구 모양"],
      output: "정사각, 배경 단색.",
    }),
  },
  {
    shotType: "사용 장면",
    aspect: "landscape",
    concept: "아침 욕실 선반 위, 손이 제품을 집어 드는 생활 장면. (데모)",
    brief: brief({
      purpose: "일상에서 쓰는 모습을 보여 줘 사용 상황을 떠올리게 한다.",
      concept: "감성 라이프스타일, 자연광.",
      subject: "나무 선반 위 제품과, 화면 오른쪽에서 들어오는 30대 여성의 오른손.",
      action: "오른손 엄지와 검지로 제품 몸통을 가볍게 집어 들어 올리는 순간. 손가락 모양은 용기에 맞게 자연스럽게.",
      environment: "밝은 아침 욕실. 전경은 나무 선반, 중경은 흰 타일 벽, 후경은 창으로 들어오는 빛이 흐리게.",
      composition: "제품은 가로 40% 지점, 손은 오른쪽에서 진입. 왼쪽 위 여백.",
      camera: "선반 높이에서 약간 위, 50mm 표준 표현, f/4로 제품과 손에 초점.",
      lighting: "왼쪽 창에서 들어오는 부드러운 자연광, 선반 위 옅은 그림자.",
      color: "화이트·우드·제품 색 중심, 산뜻한 중간 색온도.",
      material: "나무 결, 타일 줄눈, 피부의 자연스러운 질감.",
      atmosphere: "산뜻하고 바쁜 아침의 여유.",
      rendering: "실사 라이프스타일 사진, 과한 피부 보정 없이 자연스럽게.",
      preserve: ["제품 형태·색상·라벨"],
      exclude: [...DEMO_EXCLUDE, "비정상적인 손가락"],
      output: "가로, 손과 제품이 잘리지 않게.",
    }),
  },
  {
    shotType: "이미지 없음",
    aspect: "square",
    concept: "표와 텍스트 위주 섹션이라 이미지를 넣지 않습니다.",
    brief: emptyBrief(),
  },
];

/** 데모용 섹션별 이미지 기획 */
export function demoImagePlan(plan: EditablePlan, hasReference: boolean): Record<string, SectionImage> {
  return Object.fromEntries(
    plan.sections.map((s, i) => {
      const shot = DEMO_SHOTS[i % DEMO_SHOTS.length];
      const prompt = shot.shotType === "이미지 없음" ? "" : briefToPrompt(shot.brief, shot.aspect);
      return [
        s.id,
        {
          shotType: shot.shotType,
          concept: shot.concept,
          brief: shot.brief,
          assumptions: shot.shotType === "이미지 없음" ? [] : ["판매자가 배경을 정하지 않아 밝은 웜톤으로 정함 (데모)"],
          gptPrompt: prompt,
          dropshotPrompt: prompt,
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
