"use client";

import { useState } from "react";
import { FIELD_LABEL, SEVERITY_LABEL, applyIssue, canApply, openIssues, reviewSignature, setIssueStatus } from "@/lib/review";
import type { EditablePlan, ReviewIssue } from "@/lib/schemas";

const SEVERITY_STYLE = {
  high: "bg-red-50 text-red-700 ring-red-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  low: "bg-gray-100 text-gray-600 ring-gray-200",
} as const;

interface Props {
  plan: EditablePlan;
  onChange: (plan: EditablePlan) => void;
  reviewing: boolean;
  onReview: () => void;
  /** 이미지 문제는 이미지 탭에서 고침 */
  onGoImage: () => void;
}

export default function ReviewPanel({ plan, onChange, reviewing, onReview, onGoImage }: Props) {
  const review = plan.review;
  const hasCopy = plan.sections.some((s) => s.copy);
  const open = openIssues(plan);
  const applicable = open.filter((i) => i.suggestion && canApply(plan, i));
  const stale = review ? review.signature !== reviewSignature(plan) : false;
  const [showDone, setShowDone] = useState(false);

  /** 수정안을 넣고, 검수 기준(signature)은 검수 뒤 다른 변경이 없을 때만 따라가게 합니다 */
  function apply(issue: ReviewIssue, suggestion: string) {
    const applied = applyIssue(plan, issue, suggestion);
    if (!applied) return;
    let next = setIssueStatus(applied, issue.id, "applied", suggestion);
    if (!stale && next.review) next = { ...next, review: { ...next.review, signature: reviewSignature(next) } };
    onChange(next);
  }

  function applyAll() {
    let next = plan;
    for (const issue of applicable) {
      const applied = applyIssue(next, issue);
      if (applied) next = setIssueStatus(applied, issue.id, "applied");
    }
    if (!stale && next.review) next = { ...next, review: { ...next.review, signature: reviewSignature(next) } };
    onChange(next);
  }

  /** 넘긴 항목은 다시 열고, 적용한 항목은 카피를 원래 문구로 되돌립니다 */
  function reopen(issue: ReviewIssue) {
    if (issue.status === "applied") {
      const reverted = issue.suggestion
        ? applyIssue(plan, { ...issue, quote: issue.suggestion, status: "open" }, issue.quote)
        : null;
      if (!reverted) return;
      onChange(setIssueStatus(reverted, issue.id, "open"));
      return;
    }
    onChange(setIssueStatus(plan, issue.id, "open"));
  }

  const counts = { high: 0, medium: 0, low: 0 };
  open.forEach((i) => counts[i.severity]++);
  const sectionIndex = new Map(plan.sections.map((s, i) => [s.id, i]));
  const visible = (review?.issues ?? [])
    .filter((i) => showDone || i.status === "open")
    .sort((a, b) => (sectionIndex.get(a.sectionId) ?? 0) - (sectionIndex.get(b.sectionId) ?? 0));
  const bySection = plan.sections
    .map((s, idx) => ({ section: s, idx, issues: visible.filter((i) => i.sectionId === s.id) }))
    .filter((g) => g.issues.length);

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm">
            <p className="font-bold">상세페이지 검수</p>
            <p className="mt-0.5 text-xs text-gray-500">
              {review ? (
                <>
                  남은 항목{" "}
                  <span className={counts.high ? "font-semibold text-red-600" : ""}>꼭 고치기 {counts.high}</span> ·{" "}
                  <span className={counts.medium ? "font-semibold text-amber-700" : ""}>고치면 좋음 {counts.medium}</span> · 다듬기{" "}
                  {counts.low}
                </>
              ) : (
                "표시광고 위험 · 근거 없는 수치 · 카피와 이미지 불일치 · 맞춤법을 섹션별로 찾아 수정안을 드려요."
              )}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {applicable.length > 0 && (
              <button
                onClick={applyAll}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"
              >
                수정안 {applicable.length}개 모두 적용
              </button>
            )}
            <button
              onClick={onReview}
              disabled={reviewing || !hasCopy}
              className="rounded-lg bg-gray-900 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {reviewing ? "검수하는 중…" : review ? "다시 검수" : "🔍 검수하기"}
            </button>
          </div>
        </div>
        {review && <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">{review.summary}</p>}
        {stale && (
          <p className="mt-2 text-xs text-amber-700">검수한 뒤에 카피나 이미지가 바뀌었어요. 마무리 전에 다시 검수해 보세요.</p>
        )}
        {!hasCopy && <p className="mt-2 text-xs text-gray-500">카피 탭에서 카피를 먼저 만들어 주세요.</p>}
        <p className="mt-2 text-xs text-gray-400">
          1차 검수입니다. 법률 검토를 대신하지 않으며, 근거 자료(시험성적서·인증서)는 직접 확인해 주세요.
        </p>
      </div>

      {review && (
        <label className="flex items-center gap-2 px-1 text-xs text-gray-500">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          적용·넘긴 항목도 보기
        </label>
      )}

      {review && !bySection.length && (
        <div className="rounded-xl bg-white p-6 text-center text-sm text-gray-600 shadow-sm ring-1 ring-black/5">
          {review.issues.length ? "남은 항목이 없어요. 미리보기에서 내보내면 됩니다. ✓" : "고칠 곳을 찾지 못했어요. ✓"}
        </div>
      )}

      {bySection.map(({ section, idx, issues }) => (
        <section key={section.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
          <h3 className="mb-3 text-sm font-bold">
            <span className="mr-1.5 text-brand">{String(idx + 1).padStart(2, "0")}</span>
            {section.name}
          </h3>
          <ul className="space-y-3">
            {issues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                applicable={canApply(plan, issue)}
                revertible={issue.status !== "applied" || Boolean(issue.suggestion && canApply(plan, { ...issue, quote: issue.suggestion }))}
                onApply={(s) => apply(issue, s)}
                onDismiss={() => onChange(setIssueStatus(plan, issue.id, "dismissed"))}
                onReopen={() => reopen(issue)}
                onGoImage={onGoImage}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function IssueCard({
  issue,
  applicable,
  revertible,
  onApply,
  onDismiss,
  onReopen,
  onGoImage,
}: {
  issue: ReviewIssue;
  applicable: boolean;
  revertible: boolean;
  onApply: (suggestion: string) => void;
  onDismiss: () => void;
  onReopen: () => void;
  onGoImage: () => void;
}) {
  const [suggestion, setSuggestion] = useState(issue.suggestion);
  const done = issue.status !== "open";

  return (
    <li data-review-issue className={`rounded-lg border border-gray-200 p-3 ${done ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${SEVERITY_STYLE[issue.severity]}`}>
          {SEVERITY_LABEL[issue.severity]}
        </span>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{issue.type}</span>
        <span className="text-gray-400">{FIELD_LABEL[issue.field]}</span>
        {done && <span className="ml-auto text-gray-500">{issue.status === "applied" ? "적용함" : "넘김"}</span>}
      </div>
      {issue.quote && (
        <p className="mt-2 text-sm">
          <span className="rounded bg-red-50 px-1 text-red-700 line-through decoration-red-300">{issue.quote}</span>
        </p>
      )}
      <p className="mt-1.5 text-sm text-gray-600">{issue.reason}</p>

      {!done && issue.field !== "image" && (issue.suggestion || applicable) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">→</span>
          <input
            value={suggestion}
            onChange={(e) => setSuggestion(e.target.value)}
            aria-label="수정안"
            placeholder="바꿔 넣을 문구 (예: 받은 자료의 실제 수치)"
            className="min-w-0 flex-1 rounded-md border border-emerald-200 bg-emerald-50/50 px-2.5 py-1.5 text-sm outline-none focus:border-brand"
          />
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap justify-end gap-2 text-sm">
        {done ? (
          revertible && <button onClick={onReopen} className="rounded-md px-2.5 py-1 text-gray-500 hover:text-gray-800">
            되돌리기
          </button>
        ) : (
          <>
            {issue.field === "image" ? (
              <button onClick={onGoImage} className="rounded-md border border-gray-300 px-2.5 py-1 hover:bg-gray-50">
                이미지 탭에서 고치기
              </button>
            ) : !applicable && issue.quote ? (
              <span className="self-center text-xs text-gray-400">카피가 바뀌어 자동 적용할 수 없어요. 카피 탭에서 고쳐 주세요.</span>
            ) : null}
            <button onClick={onDismiss} className="rounded-md px-2.5 py-1 text-gray-500 hover:text-gray-800">
              괜찮음
            </button>
            {applicable && (issue.suggestion || suggestion !== issue.suggestion) && (
              <button
                onClick={() => onApply(suggestion.trim())}
                className="rounded-md bg-brand px-3 py-1 font-medium text-white"
              >
                수정안 적용
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
