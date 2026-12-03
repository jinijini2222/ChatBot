import type { Category, Channel } from "./presets";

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
