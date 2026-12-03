"use client";

// 이미지 생성 예상 비용을 이 브라우저에서 월별로 합산합니다.
// 실제 청구 금액과 다를 수 있으므로, 확실한 상한은 OpenAI 대시보드의 프로젝트 예산 한도로 거세요.

const KEY = "dp-image-spend";

const thisMonth = () => new Date().toISOString().slice(0, 7);

export function getMonthlySpend(): number {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { month: string; usd: number } | null;
    return saved?.month === thisMonth() ? saved.usd : 0;
  } catch {
    return 0;
  }
}

export function addMonthlySpend(usd: number): number {
  const next = Math.round((getMonthlySpend() + usd) * 1000) / 1000;
  try {
    localStorage.setItem(KEY, JSON.stringify({ month: thisMonth(), usd: next }));
  } catch {
    /* 저장 실패는 무시 */
  }
  return next;
}
