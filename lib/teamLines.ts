import type { MemberId } from "./team";

// 회의실 말풍선 대사: 평소에는 무작위로, 일하는 중에는 담당 캐릭터가 지금 하는 일을 말해요.

export const IDLE_LINES: Record<MemberId, string[]> = {
  planner: [
    "오늘도 잘 팔리는 페이지 만들어 봐요!",
    "자료가 더 있으면 언제든 올려 주세요",
    "섹션 순서는 기획안 탭에서 바꿀 수 있어요",
    "커피 한 잔 더 할 사람?",
    "고객이 제일 궁금한 게 뭘까요?",
  ],
  copywriter: [
    "첫 줄에서 승부가 나요",
    "'최고'는… 근거부터 보여 주세요",
    "짧을수록 세게 남아요",
    "이 문장, 한 번만 더 다듬을게요",
    "대안 3개 필요하면 말해요",
  ],
  designer: [
    "빛이 예쁘게 들어오는 컷이 좋아요",
    "제품 모양은 사진 그대로!",
    "이 섹션엔 손에 든 컷 어때요?",
    "배경 색은 가이드 따라갈게요",
    "여백도 디자인이에요",
  ],
  reviewer: [
    "음… 이 숫자 근거 있나요?",
    "올리기 전에 검수 한 번!",
    "천천히, 꼼꼼히",
    "위험 표현은 제가 잡을게요",
    "[자료 필요] 남은 곳 없죠?",
  ],
  guide: [
    "브랜드 규칙은 제가 챙길게요!",
    "금지어 수첩 업데이트 완료!",
    "시리즈마다 가이드를 따로 둘 수 있어요",
    "로고는 투명 PNG가 제일 예뻐요",
    "삐약! 색이 가이드랑 같은지 볼게요",
  ],
};

export type TeamActivity = "chat" | "attach" | "plan" | "copy" | "image" | "review";

export const BUSY_LINES: Record<TeamActivity, { by: MemberId; text: string }> = {
  chat: { by: "planner", text: "음음, 듣고 있어요…" },
  attach: { by: "planner", text: "자료 꼼꼼히 읽는 중이에요…" },
  plan: { by: "planner", text: "기획안 정리하는 중이에요…" },
  copy: { by: "copywriter", text: "카피 쓰는 중… 조용히 부탁해요" },
  image: { by: "designer", text: "이미지 구상하는 중이에요 🎨" },
  review: { by: "reviewer", text: "한 줄씩 검수하는 중…" },
};
