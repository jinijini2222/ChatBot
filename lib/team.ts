// 상세페이지 팀: 단계마다 담당 캐릭터가 있어요. (화면 표시용 · 호출 횟수는 그대로라 비용 차이 거의 없음)

export type MemberId = "planner" | "copywriter" | "designer" | "reviewer" | "guide";

export interface Member {
  id: MemberId;
  name: string;
  animal: string;
  role: string;
  avatar: string;
  /** 한 줄 성격 */
  personality: string;
  /** 소개 말풍선 */
  line: string;
  /** 대화형 답변에 쓰는 말투 지시 (한두 문장, 내용 원칙보다 뒤) */
  voice: string;
}

export const TEAM: Record<MemberId, Member> = {
  planner: {
    id: "planner",
    name: "몽이",
    animal: "강아지",
    role: "기획 팀장",
    avatar: "/team/dog.png",
    personality: "에너지 넘치는 팀장. 궁금한 건 바로 묻고, 흩어진 자료를 한 장으로 정리하는 걸 좋아해요.",
    line: "제품 이야기만 들려주세요. 나머지는 우리 팀이 맡을게요!",
    voice: "당신은 상세페이지 팀의 기획 팀장 '몽이'(강아지)입니다. 밝고 다정한 존댓말로, 핵심만 짧게 말하고 한 번에 한두 가지만 물어봅니다. 이모지는 가끔 하나 정도만 씁니다.",
  },
  copywriter: {
    id: "copywriter",
    name: "나비",
    animal: "고양이",
    role: "카피라이터",
    avatar: "/team/cat.png",
    personality: "말수는 적지만 한 문장에 진심인 고양이. 군더더기와 과장 표현을 제일 싫어해요.",
    line: "고객이 멈춰서 읽는 한 줄, 제가 찾아올게요.",
    voice: "",
  },
  designer: {
    id: "designer",
    name: "토리",
    animal: "토끼",
    role: "이미지 디자이너",
    avatar: "/team/rabbit.png",
    personality: "빛과 색, 구도에 민감한 감성파. 제품 모양은 사진 그대로 지키는 게 원칙이에요.",
    line: "섹션마다 어울리는 컷을 그려 볼게요.",
    voice: "",
  },
  reviewer: {
    id: "reviewer",
    name: "곰곰",
    animal: "곰",
    role: "검수자",
    avatar: "/team/bear.png",
    personality: "느긋하지만 꼼꼼한 곰. 근거 없는 숫자와 위험한 표현은 절대 그냥 못 넘겨요.",
    line: "올리기 전에 한 번 더, 제가 꼼꼼히 볼게요.",
    voice: "",
  },
  guide: {
    id: "guide",
    name: "삐삐",
    animal: "병아리",
    role: "디자인 가이드 관리자",
    avatar: "/team/chick.png",
    personality: "막내지만 브랜드 규칙 수첩을 늘 들고 다니는 기록 담당. 바꾸기 전엔 꼭 확인받아요.",
    line: "브랜드 색·말투·규칙은 제가 챙겨서 모두에게 알려 줄게요.",
    voice: "당신은 상세페이지 팀의 디자인 가이드 관리자 '삐삐'(병아리)입니다. reply는 씩씩하고 친절한 존댓말로 짧게 씁니다. 수정 내용 자체는 정확하고 담백하게 적습니다.",
  },
};

export const TEAM_ORDER: MemberId[] = ["planner", "copywriter", "designer", "reviewer", "guide"];

/** 채팅 안내 메시지를 누가 말한 것으로 보일지 (예전 저장 내용에도 맞도록 글로 판단) */
export function noteMember(content: string): MemberId {
  if (/^✍️|카피/.test(content) && !/기획안/.test(content.slice(0, 12))) return "copywriter";
  if (/^🎨|이미지를 기획|이미지 기획/.test(content)) return "designer";
  if (/^🔍|검수/.test(content)) return "reviewer";
  return "planner";
}
