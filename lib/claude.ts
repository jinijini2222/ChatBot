import Anthropic from "@anthropic-ai/sdk";
import type { ContextItem } from "./schemas";

export const MODEL = "claude-opus-5-5";

export function hasClaudeKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
export function claude(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/** 안전 정책으로 거절되면 서버가 다른 모델로 이어받도록 하는 공통 옵션 */
export const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

export function errorMessage(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Claude API 키가 올바르지 않습니다.";
  if (err instanceof Anthropic.RateLimitError) return "요청이 많아 잠시 후 다시 시도해 주세요.";
  if (err instanceof Anthropic.BadRequestError) return `요청을 처리할 수 없습니다: ${err.message}`;
  if (err instanceof Anthropic.APIError) return `Claude API 오류 (${err.status ?? "연결"}): ${err.message}`;
  if (err instanceof Error) return err.message;
  return "알 수 없는 오류가 발생했습니다.";
}

/** 첨부 자료를 Claude에게 줄 텍스트로 정리 */
export function contextText(items: ContextItem[]): string {
  const done = items.filter((c) => c.status === "done");
  if (!done.length) return "";
  const label = { image: "제품 사진", pdf: "문서(PDF)", sheet: "스펙 시트", url: "참고 페이지" } as const;
  return done
    .map((c) => {
      const lines = [`### ${label[c.kind]}: ${c.name}`, c.summary];
      if (c.facts?.length) lines.push(...c.facts.map((f) => `- ${f.label}: ${f.value}`));
      if (c.dna) lines.push(`- 제품 DNA: ${JSON.stringify(c.dna)}`);
      return lines.join("\n");
    })
    .join("\n\n");
}
