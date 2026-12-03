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

// ---------- 비용 추정 ----------

export const COST_HEADER = "X-Cost-Usd";
/** 스트리밍 채팅 끝에 붙이는 비용 표시 (화면에는 보이지 않음) */
export const COST_SENTINEL = "\u0000COST:";

interface UsageLike {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** 100만 토큰당 USD. Claude Opus 5.5 기준 (입력 $4 · 출력 $20 · 캐시 읽기 $0.20 · 5분 캐시 쓰기 $5).
 *  CLAUDE_PRICE_USD="input=4,output=20,cacheRead=0.2,cacheWrite=5" 로 바꿀 수 있습니다. */
function claudePrices() {
  const prices = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
  for (const part of (process.env.CLAUDE_PRICE_USD ?? "").split(",")) {
    const [k, v] = part.split("=").map((x) => x.trim());
    if (k in prices && Number(v) >= 0 && v !== "") prices[k as keyof typeof prices] = Number(v);
  }
  return prices;
}

/** 응답 usage로 예상 비용(USD) 계산. 서버 측 대체 모델로 처리된 경우 실제와 다를 수 있습니다. */
export function usageCostUsd(usage: UsageLike | null | undefined): number {
  if (!usage) return 0;
  const p = claudePrices();
  return (
    (usage.input_tokens * p.input +
      usage.output_tokens * p.output +
      (usage.cache_read_input_tokens ?? 0) * p.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
    1_000_000
  );
}

export const costHeaders = (usd: number) => ({ [COST_HEADER]: usd.toFixed(6) });
