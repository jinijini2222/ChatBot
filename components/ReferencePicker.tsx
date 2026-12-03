"use client";

import { useEffect, useState } from "react";
import { getChannel } from "@/lib/presets";

// 새 작업 기획 전에: 같은 제품군에서 전환율이 높았던 페이지를 골라 기획·카피에 참고합니다.

export interface ReferenceItem {
  id: string;
  title: string;
  channelId: string;
  conversion: number;
  views: number;
  orders: number;
  sections: { name: string; headline?: string }[];
}

interface Props {
  categoryId: string;
  categoryLabel: string;
  excludeId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
}

export default function ReferencePicker({ categoryId, categoryLabel, excludeId, selected, onChange }: Props) {
  const [data, setData] = useState<{ key: string; references: ReferenceItem[]; rate: number | null } | null>(null);
  const [open, setOpen] = useState("");
  const key = `${categoryId}:${excludeId}`;

  useEffect(() => {
    let alive = true;
    fetch(`/api/insights?category=${encodeURIComponent(categoryId)}&exclude=${encodeURIComponent(excludeId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const references = (d.references ?? []) as ReferenceItem[];
        setData({ key, references, rate: d.categoryRate?.count >= 2 ? d.categoryRate.rate : null });
        // 처음에는 가장 잘 팔린 페이지 하나를 골라 둠
        onChange(references.slice(0, 1).map((r) => r.id));
      })
      .catch(() => alive && setData({ key, references: [], rate: null }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!data || data.key !== key || !data.references.length) return null;
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id].slice(-2));

  return (
    <div className="mx-auto mt-6 max-w-md rounded-xl bg-white p-4 text-left shadow-sm ring-1 ring-black/5" data-references>
      <p className="text-sm font-bold text-gray-800">📈 잘 팔린 페이지 참고하기</p>
      <p className="mt-1 text-xs leading-relaxed text-gray-500">
        {categoryLabel}에서 전환율이 높았던 페이지예요{data.rate !== null && ` (제품군 평균 ${data.rate}%)`}. 고른 페이지의 섹션 흐름과
        헤드카피 말투를 기획안·카피에 참고해요. 다른 제품의 수치·효능은 가져오지 않아요.
      </p>
      <ul className="mt-3 space-y-1.5">
        {data.references.map((r) => (
          <li key={r.id} className="rounded-lg border border-gray-200 px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`${r.title} 참고`} />
              <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                전환율 {r.conversion}%
              </span>
            </label>
            <div className="mt-1 flex items-center gap-2 pl-6 text-[11px] text-gray-400">
              <span>
                {getChannel(r.channelId).label} · 조회 {r.views.toLocaleString("ko-KR")} · 주문 {r.orders.toLocaleString("ko-KR")}
              </span>
              <button onClick={() => setOpen((v) => (v === r.id ? "" : r.id))} className="ml-auto underline">
                {open === r.id ? "접기" : "구성 보기"}
              </button>
            </div>
            {open === r.id && (
              <ol className="mt-1.5 list-decimal space-y-0.5 pl-10 text-[11px] text-gray-600">
                {r.sections.map((s, i) => (
                  <li key={i}>
                    <b className="font-medium">{s.name}</b>
                    {s.headline && <span className="text-gray-400"> — {s.headline}</span>}
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-gray-400">
        {selected.length ? `${selected.length}개 참고 · 최대 2개` : "참고하지 않고 만들어요"} · 조회 100회 이상, 주문이 있는 페이지만 보여요
      </p>
    </div>
  );
}
