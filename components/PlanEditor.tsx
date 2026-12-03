"use client";

import type { EditablePlan, PlanSection, ProductDNA } from "@/lib/schemas";

const field = "w-full rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand";

function Label({ children }: { children: React.ReactNode }) {
  return <p className="mb-1 text-xs font-medium text-gray-500">{children}</p>;
}

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold">{title}</h3>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

/** 줄바꿈으로 구분한 목록 입력 */
function ListInput({ value, onChange, rows = 3 }: { value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  return (
    <textarea
      className={`${field} resize-y`}
      rows={rows}
      value={value.join("\n")}
      onChange={(e) => onChange(e.target.value.split("\n"))}
      onBlur={(e) => onChange(e.target.value.split("\n").filter((s) => s.trim()))}
    />
  );
}

export default function PlanEditor({
  plan,
  onChange,
}: {
  plan: EditablePlan;
  onChange: (plan: EditablePlan) => void;
}) {
  const set = <K extends keyof EditablePlan>(key: K, value: EditablePlan[K]) => onChange({ ...plan, [key]: value });
  const setDNA = <K extends keyof ProductDNA>(key: K, value: ProductDNA[K]) =>
    plan.productDNA && set("productDNA", { ...plan.productDNA, [key]: value });

  const setSection = (id: string, patch: Partial<PlanSection>) =>
    set(
      "sections",
      plan.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  const move = (index: number, delta: number) => {
    const next = [...plan.sections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set("sections", next);
  };
  const remove = (id: string) => set("sections", plan.sections.filter((s) => s.id !== id));
  const add = () =>
    set("sections", [
      ...plan.sections,
      { id: `s${Date.now().toString(36)}`, name: "새 섹션", goal: "", keyMessage: "", materials: [] },
    ]);

  return (
    <div className="space-y-4">
      {plan.basedOn && plan.basedOn.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800" data-based-on>
          <span className="font-semibold">📈 참고한 잘 팔린 페이지</span>
          {plan.basedOn.map((r) => (
            <span key={r.id} className="rounded-full bg-white px-2 py-0.5 ring-1 ring-emerald-200">
              {r.title} · 전환율 {r.conversion}%
            </span>
          ))}
          <span className="text-emerald-700/70">섹션 흐름·헤드카피 말투만 참고했어요</span>
          <button
            onClick={() => onChange({ ...plan, basedOn: undefined })}
            className="ml-auto text-emerald-700/70 underline hover:text-emerald-900"
          >
            참고 끄기
          </button>
        </div>
      )}
      <Card title="정보 요약">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>제품명</Label>
            <input className={field} value={plan.productName} onChange={(e) => set("productName", e.target.value)} />
          </div>
          <div>
            <Label>타겟 고객</Label>
            <input className={field} value={plan.target} onChange={(e) => set("target", e.target.value)} />
          </div>
        </div>
        <div>
          <Label>한 줄 소개</Label>
          <input className={field} value={plan.oneLiner} onChange={(e) => set("oneLiner", e.target.value)} />
        </div>
        <div>
          <Label>핵심 특징·차별점 (줄마다 하나)</Label>
          <ListInput value={plan.usps} onChange={(v) => set("usps", v)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>가격·구성</Label>
            <input className={field} value={plan.priceAndOptions} onChange={(e) => set("priceAndOptions", e.target.value)} />
          </div>
          <div>
            <Label>톤앤매너</Label>
            <input className={field} value={plan.tone} onChange={(e) => set("tone", e.target.value)} />
          </div>
        </div>
        {plan.facts.length > 0 && (
          <div>
            <Label>확인된 스펙·인증</Label>
            <div className="space-y-1.5">
              {plan.facts.map((f, i) => (
                <div key={i} className="grid grid-cols-[120px_1fr] gap-2">
                  <input
                    className={field}
                    value={f.label}
                    onChange={(e) => set("facts", plan.facts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  />
                  <input
                    className={field}
                    value={f.value}
                    onChange={(e) => set("facts", plan.facts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card title="제품 DNA">
        {plan.productDNA ? (
          <>
            <p className="text-xs text-gray-500">이미지를 생성할 때마다 이 정보를 넣어 제품 모습이 달라지지 않게 합니다.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>형태</Label>
                <input className={field} value={plan.productDNA.shape} onChange={(e) => setDNA("shape", e.target.value)} />
              </div>
              <div>
                <Label>소재·질감</Label>
                <input className={field} value={plan.productDNA.material} onChange={(e) => setDNA("material", e.target.value)} />
              </div>
              <div>
                <Label>로고·라벨</Label>
                <input
                  className={field}
                  value={plan.productDNA.logoAndLabel}
                  onChange={(e) => setDNA("logoAndLabel", e.target.value)}
                />
              </div>
              <div>
                <Label>패키지</Label>
                <input className={field} value={plan.productDNA.packaging} onChange={(e) => setDNA("packaging", e.target.value)} />
              </div>
            </div>
            <div>
              <Label>색상 (줄마다 하나)</Label>
              <ListInput value={plan.productDNA.colors} onChange={(v) => setDNA("colors", v)} rows={2} />
            </div>
            <div>
              <Label>꼭 유지할 디테일 (줄마다 하나)</Label>
              <ListInput value={plan.productDNA.details} onChange={(v) => setDNA("details", v)} />
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-500">
            제품 사진을 올리면 형태·색상·로고 위치를 정리해 이미지 생성에 고정으로 사용합니다.
          </p>
        )}
      </Card>

      <Card
        title={`섹션 구성안 (${plan.sections.length})`}
        action={
          <button onClick={add} className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50">
            + 섹션 추가
          </button>
        }
      >
        {plan.sections.map((s, i) => (
          <div key={s.id} className="rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-2">
              <span className="w-6 text-xs font-semibold text-brand">{String(i + 1).padStart(2, "0")}</span>
              <input
                className={`${field} font-semibold`}
                value={s.name}
                onChange={(e) => setSection(s.id, { name: e.target.value })}
                aria-label="섹션 이름"
              />
              <div className="flex shrink-0 gap-1 text-gray-500">
                <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded px-1.5 hover:bg-gray-100 disabled:opacity-30" aria-label="위로">
                  ↑
                </button>
                <button
                  onClick={() => move(i, 1)}
                  disabled={i === plan.sections.length - 1}
                  className="rounded px-1.5 hover:bg-gray-100 disabled:opacity-30"
                  aria-label="아래로"
                >
                  ↓
                </button>
                <button onClick={() => remove(s.id)} className="rounded px-1.5 hover:bg-red-50 hover:text-red-600" aria-label="삭제">
                  ✕
                </button>
              </div>
            </div>
            <div className="mt-2 space-y-2 pl-8">
              <input
                className={field}
                placeholder="역할 (이 섹션에서 고객이 얻는 것)"
                value={s.goal}
                onChange={(e) => setSection(s.id, { goal: e.target.value })}
              />
              <input
                className={field}
                placeholder="핵심 메시지 초안"
                value={s.keyMessage}
                onChange={(e) => setSection(s.id, { keyMessage: e.target.value })}
              />
              {s.materials.length > 0 && <p className="text-xs text-gray-500">필요 자료: {s.materials.join(", ")}</p>}
            </div>
          </div>
        ))}
      </Card>

      {plan.missing.length > 0 && (
        <Card title="더 있으면 좋은 자료">
          <ul className="space-y-1 text-sm">
            {plan.missing.map((m, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-amber-600">•</span>
                {m}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
