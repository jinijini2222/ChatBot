import type { EditablePlan, Review, ReviewField, ReviewIssue, ReviewOutput, SectionCopy } from "./schemas";

// ⑤ 검수: 검수 결과를 기획안에 붙이고, 수정안을 카피에 적용합니다. (브라우저·서버 공용)

export const SEVERITY_LABEL = { high: "꼭 고치기", medium: "고치면 좋음", low: "다듬기" } as const;
export const FIELD_LABEL: Record<ReviewField, string> = {
  headline: "헤드카피",
  subhead: "소제목",
  body: "본문",
  bullets: "포인트",
  image: "이미지",
};

/** 카피·이미지가 검수 뒤에 바뀌었는지 비교하는 값 */
export function reviewSignature(plan: EditablePlan): string {
  return JSON.stringify(plan.sections.map((s) => [s.id, s.copy ?? null, s.image?.imageId ?? null, s.image?.concept ?? null]));
}

export function toReview(plan: EditablePlan, out: ReviewOutput): Review {
  const ids = new Set(plan.sections.map((s) => s.id));
  const stamp = Date.now().toString(36);
  return {
    summary: out.summary,
    issues: out.issues
      .filter((i) => ids.has(i.sectionId))
      .map((i, n) => ({ ...i, quote: i.quote.trim(), suggestion: i.suggestion.trim(), id: `r-${stamp}-${n}`, status: "open" as const })),
    reviewedAt: new Date().toISOString(),
    signature: reviewSignature(plan),
  };
}

/** 이 수정안을 카피에 자동으로 넣을 수 있는지: 문제 문구가 지금 카피에 그대로 있어야 함 */
export function canApply(plan: EditablePlan, issue: ReviewIssue): boolean {
  if (issue.field === "image" || !issue.quote) return false;
  const copy = plan.sections.find((s) => s.id === issue.sectionId)?.copy;
  if (!copy) return false;
  return issue.field === "bullets" ? copy.bullets.some((b) => b.includes(issue.quote)) : copy[issue.field].includes(issue.quote);
}

/** quote를 suggestion으로 바꾼 기획안. 못 바꾸면 null */
export function applyIssue(plan: EditablePlan, issue: ReviewIssue, suggestion = issue.suggestion): EditablePlan | null {
  if (!canApply(plan, issue)) return null;
  const replace = (text: string) => text.replace(issue.quote, suggestion).replace(/\s{2,}/g, " ").trim();
  return {
    ...plan,
    sections: plan.sections.map((s) => {
      if (s.id !== issue.sectionId || !s.copy) return s;
      const copy: SectionCopy =
        issue.field === "bullets"
          ? (() => {
              const idx = s.copy.bullets.findIndex((b) => b.includes(issue.quote));
              const bullets = s.copy.bullets.map((b, i) => (i === idx ? replace(b) : b)).filter(Boolean);
              return { ...s.copy, bullets };
            })()
          : { ...s.copy, [issue.field as Exclude<ReviewField, "image" | "bullets">]: replace(s.copy[issue.field as "headline"]) };
      return { ...s, copy };
    }),
  };
}

export function setIssueStatus(plan: EditablePlan, id: string, status: ReviewIssue["status"], suggestion?: string): EditablePlan {
  if (!plan.review) return plan;
  return {
    ...plan,
    review: {
      ...plan.review,
      issues: plan.review.issues.map((i) => (i.id === id ? { ...i, status, ...(suggestion !== undefined ? { suggestion } : {}) } : i)),
    },
  };
}

export const openIssues = (plan: EditablePlan | null | undefined) => plan?.review?.issues.filter((i) => i.status === "open") ?? [];

/** 검수 단계가 끝났는지: 검수했고, 남은 "꼭 고치기"가 없음 */
export function reviewDone(plan: { review?: Pick<Review, "issues"> } | null | undefined): boolean {
  if (!plan?.review) return false;
  return !plan.review.issues.some((i) => i.status === "open" && i.severity === "high");
}

/** 다시 검수할 때 판매자가 '괜찮음'으로 넘긴 항목은 다시 지적하지 않도록 전달 */
export function dismissedNotes(plan: EditablePlan): string[] {
  return (plan.review?.issues ?? [])
    .filter((i) => i.status === "dismissed")
    .map((i) => `${i.sectionId} · ${FIELD_LABEL[i.field]} · ${i.type}: "${i.quote}"`);
}
