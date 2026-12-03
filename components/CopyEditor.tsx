"use client";

import { useState } from "react";
import { checkCopy } from "@/lib/compliance";
import type { Category } from "@/lib/presets";
import type { EditablePlan, PlanSection, SectionCopy } from "@/lib/schemas";

const field = "w-full rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand";

const EMPTY: SectionCopy = { headline: "", subhead: "", body: "", bullets: [] };

interface Props {
  plan: EditablePlan;
  category: Category;
  onChange: (plan: EditablePlan) => void;
  generating: boolean;
  onGenerateAll: () => void;
  requestAlternatives: (sectionId: string, instruction: string) => Promise<SectionCopy[]>;
}

export default function CopyEditor({ plan, category, onChange, generating, onGenerateAll, requestAlternatives }: Props) {
  const written = plan.sections.filter((s) => s.copy).length;
  const issues = plan.sections.map((s) => (s.copy ? checkCopy(s.copy, category) : { risky: [], needsData: [] }));
  const riskyCount = issues.reduce((n, x) => n + x.risky.length, 0);
  const dataCount = issues.reduce((n, x) => n + x.needsData.length, 0);

  const setCopy = (id: string, copy: SectionCopy) =>
    onChange({ ...plan, sections: plan.sections.map((s) => (s.id === id ? { ...s, copy } : s)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="text-sm">
          <p className="font-bold">
            카피 {written}/{plan.sections.length} 섹션
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            {written ? (
              <>
                <span className={riskyCount ? "font-semibold text-red-600" : ""}>위험 표현 {riskyCount}건</span> ·{" "}
                <span className={dataCount ? "font-semibold text-amber-700" : ""}>자료 필요 {dataCount}건</span>
              </>
            ) : (
              "기획안의 섹션 구성과 핵심 메시지로 카피를 만듭니다."
            )}
          </p>
        </div>
        <button
          onClick={onGenerateAll}
          disabled={generating}
          className="ml-auto rounded-lg bg-gray-900 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {generating ? "카피 쓰는 중…" : written ? "전체 다시 쓰기" : "✍️ 전체 카피 만들기"}
        </button>
      </div>

      {plan.sections.map((s, i) => (
        <SectionCard
          key={s.id}
          index={i}
          section={s}
          issues={issues[i]}
          disabled={generating}
          onChange={(copy) => setCopy(s.id, copy)}
          requestAlternatives={(instruction) => requestAlternatives(s.id, instruction)}
        />
      ))}

      <p className="px-1 text-xs leading-relaxed text-gray-400">
        위험 표현 점검은 제품군별 기본 목록으로 하는 1차 확인입니다. 법률 검토를 대신하지 않으며, ⑤ 검수 단계에서 더 자세히 확인합니다.
      </p>
    </div>
  );
}

function SectionCard({
  index,
  section,
  issues,
  disabled,
  onChange,
  requestAlternatives,
}: {
  index: number;
  section: PlanSection;
  issues: { risky: string[]; needsData: string[] };
  disabled: boolean;
  onChange: (copy: SectionCopy) => void;
  requestAlternatives: (instruction: string) => Promise<SectionCopy[]>;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [alternatives, setAlternatives] = useState<SectionCopy[]>([]);
  const [error, setError] = useState("");
  const copy = section.copy;
  const set = (patch: Partial<SectionCopy>) => onChange({ ...(copy ?? EMPTY), ...patch });

  async function loadAlternatives() {
    setOpen(true);
    setLoading(true);
    setError("");
    try {
      setAlternatives(await requestAlternatives(instruction));
    } catch (err) {
      setError(err instanceof Error ? err.message : "대안을 만들지 못했어요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-brand">{String(index + 1).padStart(2, "0")}</span>
        <h3 className="text-sm font-bold">{section.name}</h3>
        {issues.risky.map((w) => (
          <span key={w} className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700" title="근거 없이 쓰면 표시광고 위반 위험이 있는 표현">
            ⚠ {w}
          </span>
        ))}
        {issues.needsData.map((d) => (
          <span key={d} className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800">
            자료 필요: {d}
          </span>
        ))}
        <button
          onClick={() => (open ? setOpen(false) : loadAlternatives())}
          disabled={disabled}
          className="ml-auto rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50 disabled:opacity-40"
        >
          {open ? "대안 닫기" : "대안 3개"}
        </button>
      </div>
      {section.goal && <p className="mt-1 text-xs text-gray-500">{section.goal}</p>}

      {copy ? (
        <div className="mt-3 space-y-2">
          <div className="relative">
            <input
              className={`${field} pr-12 font-bold`}
              value={copy.headline}
              onChange={(e) => set({ headline: e.target.value })}
              aria-label="헤드카피"
            />
            <span className={`absolute right-2.5 top-2 text-[11px] ${copy.headline.length > 22 ? "text-amber-600" : "text-gray-400"}`}>
              {copy.headline.length}자
            </span>
          </div>
          <input className={field} value={copy.subhead} onChange={(e) => set({ subhead: e.target.value })} aria-label="소제목" />
          <textarea
            className={`${field} resize-y`}
            rows={3}
            value={copy.body}
            onChange={(e) => set({ body: e.target.value })}
            aria-label="본문"
          />
          <textarea
            className={`${field} resize-y`}
            rows={Math.max(2, copy.bullets.length)}
            value={copy.bullets.join("\n")}
            placeholder="포인트 (줄마다 하나, 없으면 비워두기)"
            onChange={(e) => set({ bullets: e.target.value.split("\n") })}
            onBlur={(e) => set({ bullets: e.target.value.split("\n").filter((b) => b.trim()) })}
            aria-label="포인트"
          />
        </div>
      ) : (
        <p className="mt-3 rounded-md bg-gray-50 px-3 py-2.5 text-sm text-gray-400">아직 카피가 없어요. 전체 카피를 만들거나 대안 3개에서 골라 주세요.</p>
      )}

      {open && (
        <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <div className="flex gap-2">
            <input
              className={field}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && loadAlternatives()}
              placeholder="요청 사항 (예: 더 짧게, 감성적으로, 20대 말투로)"
            />
            <button
              onClick={loadAlternatives}
              disabled={loading}
              className="shrink-0 rounded-md bg-gray-900 px-3 text-xs font-medium text-white disabled:opacity-40"
            >
              다시 쓰기
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          {loading ? (
            <p className="mt-3 text-sm text-gray-500">대안 3개를 쓰는 중…</p>
          ) : (
            <div className="mt-3 space-y-2">
              {alternatives.map((alt, i) => (
                <div key={i} className="rounded-md bg-white p-3 ring-1 ring-black/5">
                  <p className="text-sm font-bold">{alt.headline}</p>
                  <p className="mt-0.5 text-sm text-gray-700">{alt.subhead}</p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-500">{alt.body}</p>
                  {alt.bullets.length > 0 && <p className="mt-1 text-xs text-gray-500">• {alt.bullets.join(" • ")}</p>}
                  <button
                    onClick={() => {
                      onChange(alt);
                      setOpen(false);
                    }}
                    className="mt-2 rounded-md border border-brand px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
                  >
                    이걸로 적용
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
