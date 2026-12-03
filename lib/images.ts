import type { Aspect, ProductDNA } from "./schemas";

// 이미지 생성 공통 규칙: 제품 DNA 고정 삽입, 크기, 비용 추정.

export const ASPECT_SIZE: Record<Aspect, string> = {
  portrait: "1024x1536",
  square: "1024x1024",
  landscape: "1536x1024",
};

export const ASPECT_LABEL: Record<Aspect, string> = { portrait: "세로", square: "정사각", landscape: "가로" };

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
