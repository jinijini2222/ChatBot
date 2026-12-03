"use client";

import { useImageUrl } from "@/lib/imagedb";
import type { Category } from "@/lib/presets";
import type { EditablePlan, SectionCopy, SectionImage } from "@/lib/schemas";

// 세로형 상세페이지 미리보기.
// 기획안이 있으면 그 섹션·핵심 메시지를, 없으면 제품군 기본 섹션 틀을 보여줍니다.
// 카피(②)와 이미지(③)가 생기면 이 자리를 채웁니다.
export default function Preview({ category, plan }: { category: Category; plan: EditablePlan | null }) {
  const sections = plan
    ? plan.sections.map((s) => ({ key: s.id, name: s.name, message: s.keyMessage, copy: s.copy, image: s.image }))
    : category.sections.map((name) => ({
        key: name,
        name,
        message: "",
        copy: undefined as SectionCopy | undefined,
        image: undefined as SectionImage | undefined,
      }));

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
          {s.copy ? (
            <>
              <h3 className="mt-3 text-xl font-bold leading-snug">{s.copy.headline}</h3>
              <p className="mt-1.5 font-medium text-gray-700">{s.copy.subhead}</p>
              <p className="mt-3 text-sm leading-relaxed text-gray-600">{s.copy.body}</p>
              {s.copy.bullets.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {s.copy.bullets.map((b, j) => (
                    <li key={j} className="flex gap-2 text-sm text-gray-700">
                      <span className="text-brand">✓</span>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              {s.message ? (
                <p className="mt-3 text-lg font-bold leading-snug text-gray-400">{s.message}</p>
              ) : (
                <div className="mt-3 h-5 w-3/4 rounded bg-gray-200" />
              )}
              <div className="mt-3 h-3 w-full rounded bg-gray-100" />
              <div className="mt-1.5 h-3 w-5/6 rounded bg-gray-100" />
            </>
          )}
          {s.image ? (
            s.image.shotType !== "이미지 없음" && <SectionPicture image={s.image} name={s.name} />
          ) : (
            i % 3 !== 2 && (
              <div className="mt-5 flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
                이미지 자리
              </div>
            )
          )}
        </section>
      ))}
    </div>
  );
}

const ASPECT_CLASS = { portrait: "aspect-[2/3]", square: "aspect-square", landscape: "aspect-[3/2]" } as const;

function SectionPicture({ image, name }: { image: SectionImage; name: string }) {
  const url = useImageUrl(image.imageId);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={`${name} 이미지`} className="mt-5 w-full rounded-lg object-cover" />;
  }
  return (
    <div
      className={`mt-5 flex ${ASPECT_CLASS[image.aspect]} items-center justify-center rounded-lg border border-dashed border-gray-300 px-6 text-center text-xs leading-relaxed text-gray-400`}
    >
      {image.status === "generating" ? "이미지 생성 중…" : `${image.shotType} · ${image.concept}`}
    </div>
  );
}
