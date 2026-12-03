"use client";

import { useEffect, useRef, useState } from "react";
import DetailPage from "./DetailPage";
import { buildDesign } from "@/lib/design";
import { download, downloadZip, nodeToPng, safeName } from "@/lib/exportPng";
import { buildFigmaFile } from "@/lib/figmaExport";
import { CHANNEL_SPECS, type ChannelSpec } from "@/lib/channelSpecs";
import type { Category, Channel } from "@/lib/presets";
import type { EditablePlan } from "@/lib/schemas";
import { RECOMMENDED, TEMPLATES, getTemplate, type TemplateId } from "@/lib/templates";
import { applyGuideToTemplate, guideLogo, guideTemplateId, type EffectiveGuide, type GuideSummary } from "@/lib/guides";

interface Props {
  category: Category;
  channel: Channel;
  plan: EditablePlan | null;
  templateId: TemplateId;
  onTemplate: (id: TemplateId) => void;
  onChange: (plan: EditablePlan) => void;
  /** 고른 디자인 가이드 (색·글자·정렬·로고를 템플릿 위에 덮어씀) */
  guide?: EffectiveGuide | null;
  /** 가이드 고르기 (서버 저장소가 있을 때) */
  guides?: GuideSummary[];
  guideId?: string;
  onGuide?: (id: string) => void;
  onManageGuides?: () => void;
  /** 상세페이지 폭 바꾸기 (채널이 여러 폭을 허용할 때) */
  onWidth?: (width: number) => void;
}

export default function Preview({ category, channel, plan, templateId, onTemplate, onChange, guide, guides, guideId = "", onGuide, onManageGuides, onWidth }: Props) {
  const g = guide?.content ?? null;
  const lockedTemplate = g?.visual.baseTemplate;
  const activeTemplateId = guideTemplateId(g, templateId);
  const template = applyGuideToTemplate(getTemplate(activeTemplateId), g);
  const logo = guideLogo(g);
  const width = channel.width;
  const frameRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(430);
  const [pageHeight, setPageHeight] = useState(0);
  const [editing, setEditing] = useState(true);
  const [ratio, setRatio] = useState(1);
  const [exporting, setExporting] = useState<"" | "full" | "sections" | "figma" | "psd" | "channel">("")
  const [psdProgress, setPsdProgress] = useState("");
  const [savedSpec, setSpec] = useState<ChannelSpec>(CHANNEL_SPECS[channel.id]);
  /** 폭을 고를 수 있는 채널은 업로드 가로 = 고른 상세페이지 폭 */
  const spec = channel.widths ? { ...savedSpec, width } : savedSpec;
  const [editSpec, setEditSpec] = useState(false);
  const [channelNote, setChannelNote] = useState("");
  const specKey = `dp-channel-spec-${channel.id}`;

  // 채널별 규격: 고친 값은 이 브라우저에 기억
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(specKey) ?? "null");
      setSpec(saved ? { ...CHANNEL_SPECS[channel.id], ...saved } : CHANNEL_SPECS[channel.id]);
    } catch {
      setSpec(CHANNEL_SPECS[channel.id]);
    }
    setChannelNote("");
  }, [specKey, channel.id]);

  function updateSpec(patch: Partial<ChannelSpec>) {
    const next = { ...savedSpec, ...patch };
    setSpec(next);
    try {
      localStorage.setItem(specKey, JSON.stringify({ width: next.width, maxHeight: next.maxHeight, maxMB: next.maxMB }));
    } catch {
      /* 저장 못 해도 이번에는 적용 */
    }
  }

  function resetSpec() {
    setSpec(CHANNEL_SPECS[channel.id]);
    try {
      localStorage.removeItem(specKey);
    } catch {
      /* 무시 */
    }
  };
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
  const reviewHigh = plan?.review?.issues.filter((i) => i.status === "open" && i.severity === "high").length ?? 0;
  const baseName = `${safeName(plan?.productName ?? "상세페이지")}_${template.label}_${width}px`;

  function confirmExport() {
    const warnings = [];
    if (needsData) warnings.push(`[자료 필요] 표시 ${needsData}곳`);
    if (missingImages) warnings.push(`빈 이미지 ${missingImages}곳`);
    if (reviewHigh) warnings.push(`검수 '꼭 고치기' ${reviewHigh}개`);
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

  async function exportFigma() {
    if (exporting || !confirmExport()) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExporting("figma");
    setError("");
    try {
      const file = await buildFigmaFile(buildDesign(plan, category, template, width, logo), {
        name: `${plan?.productName ?? "상세페이지"} · ${template.label} · ${width}px`,
        width,
        template: template.id,
      });
      download(new Blob([JSON.stringify(file)], { type: "application/json" }), `${baseName}.figma.json`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "피그마 파일을 만들지 못했어요.");
    } finally {
      setExporting("");
    }
  }

  async function exportPsd() {
    const page = pageRef.current?.querySelector<HTMLElement>("[data-detail-page]");
    if (!page || exporting || !confirmExport()) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExporting("psd");
    setError("");
    setPsdProgress("");
    try {
      const { buildPsd } = await import("@/lib/psdExport");
      const blob = await buildPsd(page, buildDesign(plan, category, template, width, logo), ratio, (done, total) =>
        setPsdProgress(`${Math.round((done / total) * 100)}%`),
      );
      download(blob, `${baseName}${ratio > 1 ? `@${ratio}x` : ""}.psd`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PSD를 만들지 못했어요.");
    } finally {
      setExporting("");
      setPsdProgress("");
    }
  }

  async function exportChannel() {
    const page = pageRef.current?.querySelector<HTMLElement>("[data-detail-page]");
    if (!page || exporting || !confirmExport()) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setExporting("channel");
    setError("");
    setChannelNote("");
    try {
      const { exportForChannel, uploadGuide } = await import("@/lib/channelExport");
      const name = `${safeName(plan?.productName ?? "상세페이지")}_${safeName(channel.label)}`;
      const result = await exportForChannel(page, spec, name, (done, total) => setPsdProgress(`${done}/${total}`));
      const guide = new Blob(["\ufeff" + uploadGuide(channel.label, spec, result)], { type: "text/plain;charset=utf-8" });
      await downloadZip([...result.files, { name: "업로드_순서.txt", blob: guide }], `${name}_업로드용.zip`);
      setChannelNote(
        result.oversize.length
          ? `⚠ ${result.oversize.length}장이 ${spec.maxMB}MB를 넘어요. 장당 세로를 줄여 다시 받아 주세요.`
          : `${result.files.length}장으로 나눴어요 (가로 ${spec.width}px · 장당 ${spec.maxHeight}px · ${spec.maxMB}MB 이하).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "업로드용 이미지를 만들지 못했어요.");
    } finally {
      setExporting("");
      setPsdProgress("");
    }
  }

  async function downloadPlugin() {
    try {
      const files = await Promise.all(
        ["manifest.json", "code.js", "ui.html"].map(async (name) => {
          const res = await fetch(`/figma-plugin/${name}`);
          if (!res.ok) throw new Error();
          return { name: `detail-page-chatbot-figma/${name}`, blob: await res.blob() };
        }),
      );
      await downloadZip(files, "detail-page-chatbot-figma-plugin.zip");
    } catch {
      setError("플러그인 파일을 받지 못했어요. 다시 시도해 주세요.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-1 text-sm font-bold">스타일 템플릿</p>
          {guides && onGuide && <GuidePicker guides={guides} guideId={guideId} onGuide={onGuide} onManage={onManageGuides} />}
        </div>
        <div className="mt-2.5 grid grid-cols-5 gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => onTemplate(t.id)}
              title={t.description}
              disabled={Boolean(lockedTemplate)}
              aria-pressed={t.id === activeTemplateId}
              className={`rounded-lg p-1.5 text-left ring-1 transition disabled:cursor-not-allowed ${
                lockedTemplate && t.id !== activeTemplateId ? "opacity-40 " : ""
              }${
                t.id === activeTemplateId ? "ring-2 ring-brand" : "ring-gray-200 hover:ring-gray-400"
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
        {guide && (
          <p className="mt-1.5 rounded-md bg-brand-soft px-2.5 py-1.5 text-xs text-brand" data-guide-applied>
            🎨 디자인 가이드 <b>{guide.label}</b> 적용 중{lockedTemplate ? " · 가이드가 기본 템플릿을 정해 두었어요" : " · 색·글자 크기·정렬이 템플릿 위에 덮어써져요"}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-sm">
          {plan && (
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input type="checkbox" checked={editing} onChange={(e) => setEditing(e.target.checked)} />
              글자 바로 고치기
            </label>
          )}
          {channel.widths && onWidth && (
            <label className="ml-auto flex items-center gap-1.5 text-xs text-gray-600">
              상세페이지 폭
              <select
                value={width}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  onWidth(w);
                }}
                className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
                aria-label="상세페이지 폭"
              >
                {channel.widths.map((w, i) => (
                  <option key={w} value={w}>
                    {w}px{i === 0 ? " (기본)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <select
            value={ratio}
            onChange={(e) => setRatio(Number(e.target.value))}
            className={`${channel.widths && onWidth ? "" : "ml-auto "}rounded-md border border-gray-300 bg-white px-2 py-1 text-xs`}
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
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-gray-500">글자·이미지를 고칠 수 있는 디자인 파일로 받기</span>
          <button onClick={() => void downloadPlugin()} className="ml-auto text-gray-500 underline hover:text-gray-800">
            플러그인 받기
          </button>
          <button
            onClick={() => void exportFigma()}
            disabled={Boolean(exporting)}
            className="rounded-lg border border-brand px-3 py-1.5 font-medium text-brand hover:bg-brand-soft disabled:opacity-40"
          >
            {exporting === "figma" ? "만드는 중…" : "피그마로 내보내기"}
          </button>
          <button
            onClick={() => void exportPsd()}
            disabled={Boolean(exporting)}
            className="rounded-lg border border-brand px-3 py-1.5 font-medium text-brand hover:bg-brand-soft disabled:opacity-40"
          >
            {exporting === "psd" ? `만드는 중… ${psdProgress}` : "포토샵(PSD)"}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 text-xs">
          <span className="text-gray-500">
            {channel.label} 규격: 가로 {spec.width}px · 장당 세로 {spec.maxHeight.toLocaleString()}px · {spec.maxMB}MB 이하 · JPG{" "}
            <button onClick={() => setEditSpec((v) => !v)} className="underline hover:text-gray-800">
              {editSpec ? "닫기" : "규격 고치기"}
            </button>
          </span>
          <button
            onClick={() => void exportChannel()}
            disabled={Boolean(exporting)}
            className="ml-auto rounded-lg bg-brand px-3 py-1.5 font-medium text-white disabled:opacity-40"
          >
            {exporting === "channel" ? `나누는 중… ${psdProgress}` : `${channel.label} 업로드용 (zip)`}
          </button>
        </div>
        {editSpec && (
          <div className="mt-2 flex flex-wrap items-end gap-3 rounded-lg bg-gray-50 p-2.5 text-xs">
            {(
              [
                ["width", "가로 (px)", 600, 1400],
                ["maxHeight", "장당 세로 최대 (px)", 500, 20000],
                ["maxMB", "장당 용량 최대 (MB)", 0.3, 50],
              ] as const
            )
              // 폭을 고르는 채널은 가로를 위의 "상세페이지 폭"으로 정함
              .filter(([key]) => !(channel.widths && key === "width"))
              .map(([key, label, min, max]) => (
              <label key={key} className="flex flex-col gap-1 text-gray-600">
                {label}
                <input
                  // 값이 바뀌면(기본값 등) 입력칸도 새로 그림
                  key={`${key}-${spec[key]}`}
                  type="number"
                  min={min}
                  max={max}
                  step={key === "maxMB" ? 0.5 : 10}
                  defaultValue={spec[key]}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v) || e.target.value === "") return void (e.target.value = String(spec[key]));
                    updateSpec({ [key]: Math.min(max, Math.max(min, v)) });
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className="w-28 rounded-md border border-gray-300 bg-white px-2 py-1"
                />
              </label>
            ))}
            <button onClick={resetSpec} className="pb-1 text-gray-500 underline hover:text-gray-800">
              기본값
            </button>
            <p className="basis-full text-gray-400">
              기본값 근거: {CHANNEL_SPECS[channel.id].note}. 판매자센터 공지와 다르면 고쳐 주세요 (이 브라우저에 기억돼요).
            </p>
          </div>
        )}
        {channelNote && <p className="mt-2 text-xs text-gray-600">{channelNote}</p>}
        {(needsData > 0 || missingImages > 0 || reviewHigh > 0) && (
          <p className="mt-2 text-xs text-amber-700">
            {[
              needsData > 0 && `[자료 필요] ${needsData}곳`,
              missingImages > 0 && `빈 이미지 ${missingImages}곳`,
              reviewHigh > 0 && `검수 '꼭 고치기' ${reviewHigh}개`,
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            — 저장 전에 확인해 주세요.
          </p>
        )}
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>

      <div ref={frameRef} className="mx-auto w-full max-w-[600px]">
        <div className="overflow-hidden rounded-md shadow-sm" style={{ height: pageHeight * scale || undefined }}>
          <div ref={pageRef} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <DetailPage plan={plan} category={category} template={template} width={width} editable={editing} onChange={onChange} logo={logo} />
          </div>
        </div>
        {plan && editing && <p className="mt-2 text-center text-xs text-gray-400">제목·소제목·본문·포인트를 눌러 바로 고칠 수 있어요.</p>}
      </div>
    </div>
  );
}

/** 디자인 가이드 고르기: 브랜드 → 시리즈 */
function GuidePicker({ guides, guideId, onGuide, onManage }: { guides: GuideSummary[]; guideId: string; onGuide: (id: string) => void; onManage?: () => void }) {
  const current = guides.find((g) => g.id === guideId);
  const brandId = current?.kind === "series" ? (current.brandId ?? "") : (current?.id ?? "");
  const brands = guides.filter((g) => g.kind === "brand");
  const series = guides.filter((g) => g.kind === "series" && g.brandId === brandId);
  const select = "rounded-md border border-gray-300 bg-white px-2 py-1 text-xs disabled:opacity-40";
  if (!brands.length) {
    return onManage ? (
      <button onClick={onManage} className="rounded-md border border-dashed border-gray-300 px-2 py-1 text-xs text-gray-500 hover:bg-gray-50">
        + 브랜드 디자인 가이드 만들기
      </button>
    ) : null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-guide-picker>
      <select aria-label="브랜드" value={brandId} onChange={(e) => onGuide(e.target.value)} className={select}>
        <option value="">브랜드 가이드 없음</option>
        {brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <select
        aria-label="시리즈"
        value={current?.kind === "series" ? current.id : ""}
        onChange={(e) => onGuide(e.target.value || brandId)}
        disabled={!brandId || !series.length}
        className={select}
      >
        <option value="">{brandId && !series.length ? "시리즈 없음" : "시리즈 전체 (브랜드 기본)"}</option>
        {series.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {onManage && (
        <button onClick={onManage} className="text-xs text-gray-500 underline hover:text-gray-800">
          가이드 관리
        </button>
      )}
    </div>
  );
}
