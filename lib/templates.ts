// 상세페이지 스타일 템플릿.
// 색·글자 크기·정렬 같은 디자인 값만 담습니다. 내용(기획안·카피·이미지)은 그대로 두고 템플릿만 바꿀 수 있습니다.
// ⑦ 피그마 내보내기도 같은 값을 써서 미리보기와 똑같이 만듭니다.

export type TemplateId = "minimal" | "premium" | "pop" | "natural" | "tech";

export interface Template {
  id: TemplateId;
  label: string;
  description: string;
  colors: {
    /** 섹션 배경 (짝수 / 홀수) */
    bg: string;
    altBg: string;
    text: string;
    sub: string;
    accent: string;
    heroBg: string;
    heroText: string;
    heroSub: string;
    /** 포인트(불릿) 배경 */
    chipBg: string;
    placeholder: string;
  };
  align: "center" | "left";
  /** 860px 기준 글자 크기(px) */
  size: { heroTitle: number; heroSub: number; label: number; headline: number; subhead: number; body: number; bullet: number };
  weight: { heroTitle: number; headline: number };
  /** 제목 자간 (em) */
  tracking: number;
  /** 섹션 라벨: 번호 · 이름 · 번호+이름 */
  sectionLabel: "number" | "name" | "both";
  /** 불릿 모양 */
  bullet: "check" | "dot" | "chip" | "line";
  /** 섹션 위아래 여백(px) */
  padY: number;
  padX: number;
  /** 이미지 모서리 둥글기(px) · 화면 끝까지 꽉 채울지 */
  imageRadius: number;
  imageBleed: boolean;
  /** 섹션 사이에 구분선을 넣을지 */
  divider: boolean;
}

const BASE_SIZE = { heroTitle: 60, heroSub: 26, label: 20, headline: 46, subhead: 28, body: 24, bullet: 24 };

export const TEMPLATES: Template[] = [
  {
    id: "minimal",
    label: "미니멀",
    description: "흰 바탕, 넓은 여백, 가운데 정렬",
    colors: {
      bg: "#ffffff",
      altBg: "#ffffff",
      text: "#111111",
      sub: "#6b6b6b",
      accent: "#111111",
      heroBg: "#f4f4f2",
      heroText: "#111111",
      heroSub: "#6b6b6b",
      chipBg: "#f4f4f2",
      placeholder: "#ececea",
    },
    align: "center",
    size: BASE_SIZE,
    weight: { heroTitle: 700, headline: 700 },
    tracking: -0.02,
    sectionLabel: "name",
    bullet: "line",
    padY: 120,
    padX: 70,
    imageRadius: 0,
    imageBleed: true,
    divider: true,
  },
  {
    id: "premium",
    label: "프리미엄",
    description: "어두운 바탕, 골드 포인트, 고급스러운 자간",
    colors: {
      bg: "#121212",
      altBg: "#1b1a18",
      text: "#f3efe6",
      sub: "#a8a294",
      accent: "#c8a96a",
      heroBg: "#0b0b0b",
      heroText: "#f3efe6",
      heroSub: "#c8a96a",
      chipBg: "#26241f",
      placeholder: "#2a2824",
    },
    align: "center",
    size: { ...BASE_SIZE, headline: 44, label: 18 },
    weight: { heroTitle: 300, headline: 400 },
    tracking: 0.02,
    sectionLabel: "both",
    bullet: "dot",
    padY: 130,
    padX: 80,
    imageRadius: 0,
    imageBleed: false,
    divider: false,
  },
  {
    id: "pop",
    label: "팝",
    description: "선명한 색 블록, 큰 제목, 둥근 카드",
    colors: {
      bg: "#fff7e0",
      altBg: "#ffffff",
      text: "#1a1a1a",
      sub: "#4a4a4a",
      accent: "#ff5a36",
      heroBg: "#ff5a36",
      heroText: "#ffffff",
      heroSub: "#ffe8a3",
      chipBg: "#ffe8a3",
      placeholder: "#ffe1d8",
    },
    align: "left",
    size: { ...BASE_SIZE, heroTitle: 72, headline: 54, subhead: 30 },
    weight: { heroTitle: 900, headline: 800 },
    tracking: -0.025,
    sectionLabel: "number",
    bullet: "chip",
    padY: 100,
    padX: 60,
    imageRadius: 36,
    imageBleed: false,
    divider: false,
  },
  {
    id: "natural",
    label: "내추럴",
    description: "크림 바탕, 올리브 포인트, 부드러운 곡선",
    colors: {
      bg: "#f6f1e8",
      altBg: "#fbf8f2",
      text: "#3b3a30",
      sub: "#77735f",
      accent: "#6b7f4a",
      heroBg: "#e7dfcf",
      heroText: "#3b3a30",
      heroSub: "#6b7f4a",
      chipBg: "#e9e4d3",
      placeholder: "#e4dccb",
    },
    align: "center",
    size: BASE_SIZE,
    weight: { heroTitle: 600, headline: 600 },
    tracking: -0.01,
    sectionLabel: "name",
    bullet: "check",
    padY: 110,
    padX: 70,
    imageRadius: 24,
    imageBleed: false,
    divider: false,
  },
  {
    id: "tech",
    label: "테크",
    description: "네이비·블루, 왼쪽 정렬, 번호 중심",
    colors: {
      bg: "#ffffff",
      altBg: "#f2f5fa",
      text: "#0e1726",
      sub: "#56627a",
      accent: "#2f6bff",
      heroBg: "#0e1726",
      heroText: "#ffffff",
      heroSub: "#7fa4ff",
      chipBg: "#e6eeff",
      placeholder: "#dde4f0",
    },
    align: "left",
    size: { ...BASE_SIZE, label: 22 },
    weight: { heroTitle: 800, headline: 700 },
    tracking: -0.03,
    sectionLabel: "both",
    bullet: "check",
    padY: 100,
    padX: 64,
    imageRadius: 12,
    imageBleed: false,
    divider: true,
  },
];

export const getTemplate = (id: string | undefined) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** 제품군별 추천 템플릿 */
export const RECOMMENDED: Record<string, TemplateId> = {
  it: "tech",
  appliance: "tech",
  beauty: "natural",
  food: "natural",
  living: "minimal",
  fashion: "premium",
};
