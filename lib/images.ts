import type { Aspect, ImageBrief, ProductDNA } from "./schemas";

// 이미지 생성 공통 규칙: 제품 DNA 고정 삽입, 크기, 비용 추정.

export const ASPECT_SIZE: Record<Aspect, string> = {
  portrait: "1024x1536",
  square: "1024x1024",
  landscape: "1536x1024",
};

export const ASPECT_LABEL: Record<Aspect, string> = { portrait: "세로", square: "정사각", landscape: "가로" };

/** 생성 크기 비율 (프롬프트의 출력 항목에 씀) */
export const ASPECT_RATIO: Record<Aspect, string> = { portrait: "세로 2:3", square: "정사각 1:1", landscape: "가로 3:2" };

// ---------- 15단계 프롬프트 구조 (docs/IMAGE_PROMPT_KNOWLEDGE.md) ----------

type TextKey = Exclude<keyof ImageBrief, "preserve" | "exclude">;
export const BRIEF_FIELDS: { key: keyof ImageBrief; no: string; label: string; hint: string }[] = [
  { key: "purpose", no: "01", label: "목적", hint: "사용처·역할·시선 우선순위·카피 여백" },
  { key: "concept", no: "02", label: "콘셉트", hint: "메인 스타일·아트 디렉션" },
  { key: "subject", no: "03", label: "피사체", hint: "제품·인물·사물의 외형과 위치" },
  { key: "action", no: "04", label: "행동", hint: "자세·손·시선·접촉 (없으면 비움)" },
  { key: "environment", no: "05", label: "환경", hint: "장소·소재·전경/중경/후경·시간대" },
  { key: "composition", no: "06", label: "구도", hint: "배치·화면 점유율·여백·크롭" },
  { key: "camera", no: "07", label: "카메라", hint: "앵글·높이·거리·초점거리·심도" },
  { key: "lighting", no: "08", label: "조명", hint: "주광원 방향·확산·그림자·반사" },
  { key: "color", no: "09", label: "색상", hint: "메인·보조·포인트·색온도" },
  { key: "material", no: "10", label: "재질", hint: "거칠기·반사·투과·미세 질감" },
  { key: "atmosphere", no: "11", label: "분위기", hint: "감성을 시각 요소로" },
  { key: "effects", no: "12", label: "시각 효과", hint: "발생점→경로→도착점 (없으면 비움)" },
  { key: "rendering", no: "13", label: "표현 품질", hint: "실사·3D·일러스트, 선명할 대상" },
  { key: "preserve", no: "14", label: "유지", hint: "한 줄에 하나" },
  { key: "exclude", no: "14", label: "제외", hint: "한 줄에 하나" },
  { key: "output", no: "15", label: "출력", hint: "비율·배경·크롭·카피 안전 영역" },
];

export const emptyBrief = (): ImageBrief => ({
  purpose: "",
  concept: "",
  subject: "",
  action: "",
  environment: "",
  composition: "",
  camera: "",
  lighting: "",
  color: "",
  material: "",
  atmosphere: "",
  effects: "",
  rendering: "",
  preserve: [],
  exclude: [],
  output: "",
});

/**
 * 15단계 설계를 섹션별 구조화 프롬프트로 묶습니다 (지식 베이스 9절 예시 형식).
 * 비어 있는 항목은 빼고, 출력 비율은 실제 생성 크기에 맞춥니다.
 */
export function briefToPrompt(brief: ImageBrief, aspect: Aspect): string {
  const join = (...keys: TextKey[]) =>
    keys
      .map((k) => brief[k].trim())
      .filter(Boolean)
      .join(" ");
  const constraints = [
    brief.rendering.trim(),
    brief.preserve.length ? `유지: ${brief.preserve.join(", ")}.` : "",
    brief.exclude.length ? `제외: ${brief.exclude.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const output = [`${ASPECT_RATIO[aspect]}.`, brief.output.trim()].filter(Boolean).join(" ");
  const blocks: [string, string][] = [
    ["제작 목적 및 콘셉트", join("purpose", "concept")],
    ["핵심 피사체", join("subject")],
    ["행동", join("action")],
    ["환경 및 구도", join("environment", "composition")],
    ["카메라", join("camera")],
    ["조명 및 컬러", join("lighting", "color")],
    ["재질 및 분위기", join("material", "atmosphere")],
    ["시각 효과", join("effects")],
    ["표현 품질 및 제약", constraints],
    ["출력", output],
  ];
  return blocks
    .filter(([, text]) => text)
    .map(([title, text]) => `[${title}]\n${text}`)
    .join("\n\n");
}

export type ImageQuality = "low" | "medium" | "high";
export const QUALITY_LABEL: Record<ImageQuality, string> = { low: "빠른 초안", medium: "보통", high: "고품질" };

/** GPT Image 프롬프트 끝에 제품 DNA를 항상 붙입니다 (모델이 빼먹지 않도록 코드에서 고정) */
export function gptPromptWithDNA(prompt: string, dna: ProductDNA | null, useReference: boolean): string {
  const rules = [
    "Commercial e-commerce product photography for a Korean mobile detail page.",
    "Do not render any text, letters, captions or watermarks in the image (copy is added separately).",
  ];
  if (useReference) rules.push("Use the attached product photo as the exact product reference: keep its shape, colors, label and logo placement identical.");
  if (!dna) return `${prompt}\n\n${rules.join(" ")}`;
  return `${prompt}

${rules.join(" ")}
The product must match exactly:
- Shape: ${dna.shape}
- Colors: ${dna.colors.join(", ")}
- Material/finish: ${dna.material}
- Logo/label: ${dna.logoAndLabel}
- Packaging: ${dna.packaging}
- Must keep: ${dna.details.join("; ")}`;
}

/** 드롭샷용 한국어 프롬프트에도 제품 DNA를 붙입니다 */
export function dropshotPromptWithDNA(prompt: string, dna: ProductDNA | null): string {
  if (!dna) return `${prompt}\n이미지 안에 글자는 넣지 않기.`;
  return `${prompt}
제품은 반드시 다음 모습 그대로: 형태 ${dna.shape} / 색상 ${dna.colors.join(", ")} / 소재 ${dna.material} / 로고·라벨 ${dna.logoAndLabel} / 꼭 유지: ${dna.details.join(", ")}.
이미지 안에 글자는 넣지 않기.`;
}

export interface ImageSettings {
  demo: boolean;
  model: string;
  /** 품질별 1장당 예상 비용(USD) — 환경변수로 조정 */
  prices: Record<ImageQuality, number>;
  monthlyBudgetUsd: number;
}

/** "low=0.02,medium=0.07,high=0.25" 형식 */
export function parsePrices(raw: string | undefined): Record<ImageQuality, number> {
  const prices: Record<ImageQuality, number> = { low: 0.02, medium: 0.07, high: 0.25 };
  for (const part of (raw ?? "").split(",")) {
    const [k, v] = part.split("=").map((x) => x.trim());
    if ((k === "low" || k === "medium" || k === "high") && Number(v) > 0) prices[k] = Number(v);
  }
  return prices;
}

export function imageSettingsFromEnv(): ImageSettings {
  return {
    demo: !process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-sunburst",
    prices: parsePrices(process.env.IMAGE_PRICE_USD),
    monthlyBudgetUsd: Number(process.env.IMAGE_MONTHLY_BUDGET_USD) || 30,
  };
}
