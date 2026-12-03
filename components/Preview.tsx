import type { Category, Channel } from "@/lib/presets";

// 오른쪽 세로형 상세페이지 미리보기.
// 지금은 제품군 기본 섹션 틀만 보여주고, ②·③ 단계에서 카피와 이미지를 채웁니다.
export default function Preview({ category, channel }: { category: Category; channel: Channel }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-gray-200 bg-white px-5 py-3">
        <div>
          <p className="text-sm font-semibold">상세페이지 미리보기</p>
          <p className="text-xs text-gray-500">
            {channel.label} · 폭 {channel.width}px · 섹션 {category.sections.length}개
          </p>
        </div>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-500">초안 틀</span>
      </div>

      <div className="flex-1 overflow-y-auto bg-gray-100 p-6">
        <div className="mx-auto w-full max-w-[430px] overflow-hidden rounded-md bg-white shadow-sm">
          {category.sections.map((name, i) => (
            <section key={name} className={`px-6 py-8 ${i % 2 ? "bg-gray-50" : "bg-white"}`}>
              <p className="text-[11px] font-semibold tracking-wider text-brand">
                {String(i + 1).padStart(2, "0")} · {name}
              </p>
              <div className="mt-3 h-5 w-3/4 rounded bg-gray-200" />
              <div className="mt-2 h-3 w-full rounded bg-gray-100" />
              <div className="mt-1.5 h-3 w-5/6 rounded bg-gray-100" />
              {i % 3 !== 2 && (
                <div className="mt-5 flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
                  이미지 자리
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
