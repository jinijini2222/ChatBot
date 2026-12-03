"use client";

import { useEffect, useRef, useState } from "react";
import DetailPage from "./DetailPage";
import { download, downloadZip, nodeToPng, safeName } from "@/lib/exportPng";
import type { Category, Channel } from "@/lib/presets";
import type { EditablePlan } from "@/lib/schemas";
import { RECOMMENDED, TEMPLATES, getTemplate, type TemplateId } from "@/lib/templates";

interface Props {
  category: Category;
  channel: Channel;
  plan: EditablePlan | null;
  templateId: TemplateId;
  onTemplate: (id: TemplateId) => void;
  onChange: (plan: EditablePlan) => void;
}

export default function Preview({ category, channel, plan, templateId, onTemplate, onChange }: Props) {
  const template = getTemplate(templateId);
  const width = channel.width;
  const frameRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(430);
  const [pageHeight, setPageHeight] = useState(0);
  const [editing, setEditing] = useState(true);
  const [ratio, setRatio] = useState(1);
  const [exporting, setExporting] = useState<"" | "full" | "sections">("");
  const [error, setError] = useState("");

  // 화면 폭에 맞춰 줄여 보여줍니다 (실제 크기는 채널 폭 그대로)
  useEffect(() => {
    const frame = frameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;
    const ro = new ResizeObserver(() => {
      setFrameWidth(frame.clientWidth);
      setPageHeight(page.offsetHeight);
    });
    ro.observe(frame);
    ro.observe(page);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(1, frameWidth / width);
  const needsData = plan
    ? plan.sections.reduce((n, s) => n + (s.copy ? (JSON.stringify(s.copy).match(/\[자료 필요[^\]]*\]/g)?.length ?? 0) : 0), 0)
    : 0;
  const missingImages = plan ? plan.sections.filter((s) => s.image && s.image.shotType !== "이미지 없음" && !s.image.imageId).length : 0;
  const baseName = `${safeName(plan?.productName ?? "상세페이지")}_${template.label}_${width}px`;

  function confirmExport() {
    const warnings = [];
    if (needsData) warnings.push(`[자료 필요] 표시 ${needsData}곳`);
    if (missingImages) warnings.push(`빈 이미지 ${missingImages}곳`);
    return !warnings.length || confirm(`${warnings.join(", ")}이 남아 있어요. 그대로 저장할까요?`);
  }

  async function exportPng(mode: "full" | "sections") {
    const page = pageRef.current?.querySelector<HTMLElement>("[data-detail-page]");
    if (!page || exporting || !confirmExport()) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExporting(mode);
    setError("");
    try {
      if (mode === "full") {
        download(await nodeToPng(page, ratio), `${baseName}.png`);
      } else {
        const nodes = Array.from(page.querySelectorAll<HTMLElement>("[data-export-section]"));
        const files = [];
        for (const node of nodes) {
          files.push({ name: `${safeName(node.dataset.exportSection ?? "섹션")}.png`, blob: await nodeToPng(node, ratio) });
        }
        await downloadZip(files, `${baseName}_섹션별.zip`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "PNG를 만들지 못했어요.");
    } finally {
      setExporting("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <p className="text-sm font-bold">스타일 템플릿</p>
        <div className="mt-2.5 grid grid-cols-5 gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => onTemplate(t.id)}
              title={t.description}
              aria-pressed={t.id === templateId}
              className={`rounded-lg p-1.5 text-left ring-1 transition ${
                t.id === templateId ? "ring-2 ring-brand" : "ring-gray-200 hover:ring-gray-400"
              }`}
            >
              <span className="flex h-10 overflow-hidden rounded-md" aria-hidden>
                <span className="flex-[2]" style={{ background: t.colors.heroBg }} />
                <span className="flex-1" style={{ background: t.colors.bg }} />
                <span className="w-2" style={{ background: t.colors.accent }} />
              </span>
              <span className="mt-1.5 block text-xs font-semibold">
                {t.label}
                {RECOMMENDED[category.id] === t.id && <span className="ml-1 font-normal text-brand">추천</span>}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">{template.description} · 템플릿을 바꿔도 내용은 그대로예요.</p>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-sm">
          {plan && (
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input type="checkbox" checked={editing} onChange={(e) => setEditing(e.target.checked)} />
              글자 바로 고치기
            </label>
          )}
          <select
            value={ratio}
            onChange={(e) => setRatio(Number(e.target.value))}
            className="ml-auto rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
            aria-label="저장 해상도"
          >
            <option value={1}>{width}px (채널 규격)</option>
            <option value={2}>{width * 2}px (2배 고해상도)</option>
          </select>
          <button
            onClick={() => void exportPng("full")}
            disabled={Boolean(exporting)}
            className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
          >
            {exporting === "full" ? "저장 중…" : "PNG 전체 1장"}
          </button>
          <button
            onClick={() => void exportPng("sections")}
            disabled={Boolean(exporting)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50 disabled:opacity-40"
          >
            {exporting === "sections" ? "저장 중…" : "섹션별 PNG (zip)"}
          </button>
        </div>
        {(needsData > 0 || missingImages > 0) && (
          <p className="mt-2 text-xs text-amber-700">
            {needsData > 0 && `[자료 필요] ${needsData}곳`}
            {needsData > 0 && missingImages > 0 && " · "}
            {missingImages > 0 && `빈 이미지 ${missingImages}곳`} — 저장 전에 채워 주세요.
          </p>
        )}
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>

      <div ref={frameRef} className="mx-auto w-full max-w-[600px]">
        <div className="overflow-hidden rounded-md shadow-sm" style={{ height: pageHeight * scale || undefined }}>
          <div ref={pageRef} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <DetailPage plan={plan} category={category} template={template} width={width} editable={editing} onChange={onChange} />
          </div>
        </div>
        {plan && editing && <p className="mt-2 text-center text-xs text-gray-400">제목·소제목·본문·포인트를 눌러 바로 고칠 수 있어요.</p>}
      </div>
    </div>
  );
}
