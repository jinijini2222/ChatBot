"use client";

import { useEffect, useState } from "react";

// 작업별 성과 기록 (조회수·주문수·매출). 구글 시트가 연결되어 있으면 "성과기록" 탭에도 한 줄씩 쌓입니다.

interface Entry {
  date: string;
  period: string;
  views: number | null;
  orders: number | null;
  revenue: number | null;
  createdAt: string;
}

const field = "w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-xs outline-none focus:border-brand";
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const fmt = (n: number | null) => (n === null ? "–" : n.toLocaleString("ko-KR"));
interface Overview {
  summary: { views: number; orders: number; revenue: number; conversion: number | null; basisViews: number } | null;
  categoryRate: { rate: number; count: number } | null;
  grade: "상위" | "보통" | "하위" | null;
}
interface Improvement {
  summary: string;
  items: { section: string; problem: string; suggestion: string }[];
}
const GRADE_TEXT = {
  상위: "text-emerald-700",
  보통: "text-gray-700",
  하위: "text-amber-700",
} as const;

const rate = (e: Entry) => (e.views && e.orders !== null ? `${((e.orders / e.views) * 100).toFixed(2)}%` : "–");

export default function PerformancePanel({
  projectId,
  sheetsOn,
  onRecorded,
  onOpen,
}: {
  projectId: string;
  sheetsOn: boolean;
  /** 기록한 뒤 (작업 목록의 전환율 갱신용) */
  onRecorded?: () => void;
  /** 이 작업을 열어 고치기 */
  onOpen?: () => void;
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [improving, setImproving] = useState(false);
  const [improvement, setImprovement] = useState<Improvement | null>(null);
  const [improveError, setImproveError] = useState("");
  const [form, setForm] = useState({ date: today(), period: "", views: "", orders: "", revenue: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch(`/api/projects/${projectId}/performance`)
      .then((r) => r.json())
      .then((d) => {
        setEntries(d.entries ?? []);
        setOverview(d);
      })
      .catch(() => setEntries([]));
  }, [projectId]);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/performance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEntries(data.entries);
      setOverview(data);
      setImprovement(null);
      onRecorded?.();
      setForm((f) => ({ ...f, period: "", views: "", orders: "", revenue: "" }));
      setMessage(
        data.sheet === "saved"
          ? { ok: true, text: "기록했어요. 구글 시트 '성과기록'에도 넣었어요." }
          : data.sheet === "error"
            ? { ok: false, text: `기록은 저장했지만 구글 시트에 넣지 못했어요: ${data.sheetError}` }
            : { ok: true, text: "기록했어요." },
      );
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error && err.message ? err.message : "기록하지 못했어요." });
    } finally {
      setSaving(false);
    }
  }

  async function improve() {
    setImproving(true);
    setImproveError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/improve`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setImprovement(data);
    } catch (err) {
      setImproveError(err instanceof Error && err.message ? err.message : "개선 제안을 받지 못했어요.");
    } finally {
      setImproving(false);
    }
  }

  const sum = overview?.summary;
  const input = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-0.5 text-[11px] text-gray-500">
      {label}
      <input
        {...props}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className={field}
      />
    </label>
  );

  return (
    <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3" data-performance>
      <p className="text-xs font-semibold text-gray-700">성과 기록</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {input("date", "기록일", { type: "date" })}
        {input("views", "조회수", { inputMode: "numeric", placeholder: "예: 12000" })}
        {input("orders", "주문수", { inputMode: "numeric", placeholder: "예: 240" })}
        {input("revenue", "매출(원)", { inputMode: "numeric", placeholder: "예: 5,800,000" })}
        <div className="col-span-2">{input("period", "기간·메모", { placeholder: "예: 출시 첫 주, 쿠폰 행사" })}</div>
      </div>
      <div className="flex items-center gap-2">
        {message && <p className={`text-[11px] ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>}
        <button
          onClick={() => void save()}
          disabled={saving}
          className="ml-auto rounded-md bg-gray-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
        >
          {saving ? "기록 중…" : "기록하기"}
        </button>
      </div>
      <p className="text-[11px] text-gray-400">기록은 모두 더해서 전환율을 계산해요. 기간이 겹치지 않게 넣어 주세요.</p>
      {!sheetsOn && <p className="text-[11px] text-gray-400">구글 시트를 연결하면 시트에도 자동으로 쌓여요 (관리자 설정).</p>}
      {sum && sum.conversion !== null && (
        <div className="rounded-md bg-white px-2.5 py-2 text-[11px] leading-relaxed text-gray-600 ring-1 ring-gray-200" data-overview>
          <p>
            누적 조회 {fmt(sum.views)} · 주문 {fmt(sum.orders)} · 전환율 <b className="text-gray-900">{sum.conversion}%</b>
            {overview?.grade && overview.categoryRate && (
              <>
                {" "}
                — 같은 제품군 평균 {overview.categoryRate.rate}% 대비{" "}
                <b className={GRADE_TEXT[overview.grade]}>{overview.grade}</b>
              </>
            )}
          </p>
          {!overview?.grade && (
            <p className="text-gray-400">
              {sum.basisViews < 100
                ? "조회 100회가 쌓이면 같은 제품군과 비교해 등급을 매겨요."
                : "같은 제품군에 성과를 기록한 작업이 2개 이상이면 등급을 매겨요."}
            </p>
          )}
          <div className="mt-1.5 flex items-center gap-2">
            <button
              onClick={() => void improve()}
              disabled={improving}
              className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-gray-50 disabled:opacity-40"
            >
              {improving ? "분석 중…" : improvement ? "다시 제안 받기" : "💡 개선 제안 받기"}
            </button>
            {improveError && <span className="text-red-600">{improveError}</span>}
          </div>
          {improvement && (
            <div className="mt-2 space-y-1.5" data-improvement>
              <p className="text-gray-700">{improvement.summary}</p>
              <ol className="space-y-1.5">
                {improvement.items.map((it, i) => (
                  <li key={i} className="rounded-md bg-amber-50/60 px-2 py-1.5">
                    <p>
                      <span className="mr-1 rounded bg-white px-1.5 py-0.5 font-medium text-gray-700 ring-1 ring-gray-200">{it.section}</span>
                      {it.problem}
                    </p>
                    <p className="mt-0.5 text-gray-800">→ {it.suggestion}</p>
                  </li>
                ))}
              </ol>
              {onOpen && (
                <button onClick={onOpen} className="rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white">
                  이 작업 열어서 고치기
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {entries && entries.length > 0 && (
        <table className="w-full text-[11px]">
          <thead className="text-gray-400">
            <tr>
              <th className="text-left font-normal">기록일</th>
              <th className="text-right font-normal">조회</th>
              <th className="text-right font-normal">주문</th>
              <th className="text-right font-normal">전환율</th>
              <th className="text-right font-normal">매출</th>
            </tr>
          </thead>
          <tbody>
            {[...entries].reverse().slice(0, 8).map((e) => (
              <tr key={e.createdAt} className="border-t border-gray-200" title={e.period}>
                <td className="py-1">
                  {e.date}
                  {e.period && <span className="ml-1 text-gray-400">{e.period}</span>}
                </td>
                <td className="text-right">{fmt(e.views)}</td>
                <td className="text-right">{fmt(e.orders)}</td>
                <td className="text-right">{rate(e)}</td>
                <td className="text-right">{fmt(e.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
