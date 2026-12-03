import type { Category } from "./presets";
import type { SectionCopy } from "./schemas";

// 1차 표현 점검: 제품군별 위험 표현과 [자료 필요] 표시를 찾습니다.
// 법률 검토를 대신하지 않으며, ⑤ 검수 챗봇에서 정밀 검사를 합니다.

export interface CopyIssues {
  risky: string[];
  needsData: string[];
}

export function copyText(copy: SectionCopy): string {
  return [copy.headline, copy.subhead, copy.body, ...copy.bullets].join("\n");
}

export function checkCopy(copy: SectionCopy, category: Category): CopyIssues {
  const text = copyText(copy);
  const lower = text.toLowerCase();
  const risky = category.riskyWords.filter((w) => lower.includes(w.toLowerCase()));
  const needsData = Array.from(text.matchAll(/\[자료 필요[:：]?\s*([^\]]*)\]/g), (m) => m[1].trim() || "자료");
  return { risky: Array.from(new Set(risky)), needsData: Array.from(new Set(needsData)) };
}
