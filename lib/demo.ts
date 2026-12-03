import type { Category, Channel } from "./presets";
import type { EditablePlan, ProductDNA, SectionCopy } from "./schemas";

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
