import type { Category } from "@/lib/presets";
import type { EditablePlan } from "@/lib/schemas";

// 세로형 상세페이지 미리보기.
// 기획안이 있으면 그 섹션·핵심 메시지를, 없으면 제품군 기본 섹션 틀을 보여줍니다.
// 카피(②)와 이미지(③)가 생기면 이 자리를 채웁니다.
export default function Preview({ category, plan }: { category: Category; plan: EditablePlan | null }) {
  const sections = plan
    ? plan.sections.map((s) => ({ key: s.id, name: s.name, message: s.keyMessage }))
    : category.sections.map((name) => ({ key: name, name, message: "" }));

  return (
    <div className="mx-auto w-full max-w-[430px] overflow-hidden rounded-md bg-white shadow-sm">
      {plan && (
        <section className="bg-gray-900 px-6 py-10 text-white">
          <p className="text-xs tracking-wider text-white/60">{plan.oneLiner}</p>
          <h2 className="mt-2 text-2xl font-bold leading-snug">{plan.productName}</h2>
        </section>
      )}
      {sections.map((s, i) => (
        <section key={s.key} className={`px-6 py-8 ${i % 2 ? "bg-gray-50" : "bg-white"}`}>
          <p className="text-[11px] font-semibold tracking-wider text-brand">
            {String(i + 1).padStart(2, "0")} · {s.name}
          </p>
          {s.message ? (
            <p className="mt-3 text-lg font-bold leading-snug">{s.message}</p>
          ) : (
            <div className="mt-3 h-5 w-3/4 rounded bg-gray-200" />
          )}
          <div className="mt-3 h-3 w-full rounded bg-gray-100" />
          <div className="mt-1.5 h-3 w-5/6 rounded bg-gray-100" />
          {i % 3 !== 2 && (
            <div className="mt-5 flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
              이미지 자리
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
