"use client";

import { useRef, useState } from "react";
import { ASPECT_LABEL, BRIEF_FIELDS, QUALITY_LABEL, briefToPrompt, dropshotPromptWithDNA, type ImageQuality, type ImageSettings } from "@/lib/images";
import { useImageUrl } from "@/lib/imagedb";
import { SHOT_TYPES, type Aspect, type EditablePlan, type PlanSection, type SectionImage } from "@/lib/schemas";

const DROPSHOT_URL = "https://aistudio.dropshot.io/ko";
const field = "w-full rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand";
const SOURCE_LABEL: Record<NonNullable<SectionImage["source"]>, string> = {
  gpt: "GPT Image",
  dropshot: "드롭샷",
  upload: "직접 업로드",
  demo: "데모",
};

interface Props {
  plan: EditablePlan;
  settings: ImageSettings;
  spentUsd: number;
  refThumb?: string;
  planning: boolean;
  onPlan: () => void;
  onChange: (plan: EditablePlan) => void;
  onGenerate: (sectionId: string, quality: ImageQuality) => void;
  onGenerateAll: (quality: ImageQuality) => void;
  onUpload: (sectionId: string, file: File, source: "dropshot" | "upload") => void;
  onRemove: (sectionId: string) => void;
  /** 이 섹션의 프롬프트만 다시 설계 (요청은 비워도 됨) */
  onRegenerate: (sectionId: string, instruction: string) => void;
  /** 프롬프트를 다시 만드는 중인 섹션 */
  regenerating: string[];
}

export const needsImage = (s: PlanSection) => Boolean(s.image && s.image.shotType !== "이미지 없음");

export default function ImageEditor(props: Props) {
  const { plan, settings, spentUsd, refThumb, planning, onPlan, onChange, onGenerateAll } = props;
  const [quality, setQuality] = useState<ImageQuality>("medium");
  const planned = plan.sections.some((s) => s.image);
  const targets = plan.sections.filter(needsImage);
  const filled = targets.filter((s) => s.image?.imageId).length;
  const missing = targets.filter((s) => !s.image?.imageId && s.image?.status !== "generating").length;
  const busy = plan.sections.some((s) => s.image?.status === "generating");
  const price = settings.prices[quality];
  const overBudget = !settings.demo && spentUsd + price > settings.monthlyBudgetUsd;

  const setImage = (id: string, patch: Partial<SectionImage>) =>
    onChange({
      ...plan,
      sections: plan.sections.map((s) => (s.id === id && s.image ? { ...s, image: { ...s.image, ...patch } } : s)),
    });

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm">
            <p className="font-bold">{planned ? `이미지 ${filled}/${targets.length} 섹션` : "섹션별 이미지 기획"}</p>
            <p className="mt-0.5 text-xs text-gray-500">
              {planned
                ? "GPT Image로 자동 생성하거나, 드롭샷 프롬프트를 복사해 만든 뒤 결과를 올려 주세요."
                : "기획안과 카피를 보고 섹션마다 장면·프롬프트를 짭니다."}
            </p>
          </div>
          <button
            onClick={onPlan}
            disabled={planning || busy}
            className={`ml-auto rounded-lg px-3.5 py-2 text-sm font-medium disabled:opacity-40 ${
              planned ? "border border-gray-300 hover:bg-gray-50" : "bg-gray-900 text-white"
            }`}
          >
            {planning ? "이미지 기획 중…" : planned ? "기획 다시 하기" : "🎨 이미지 기획하기"}
          </button>
        </div>

        {planned && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-sm">
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              품질
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as ImageQuality)}
                className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm"
                aria-label="이미지 품질"
              >
                {(Object.keys(QUALITY_LABEL) as ImageQuality[]).map((q) => (
                  <option key={q} value={q}>
                    {QUALITY_LABEL[q]}
                    {settings.demo ? "" : ` · 약 $${settings.prices[q]}`}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => onGenerateAll(quality)}
              disabled={busy || missing === 0 || overBudget}
              className="ml-auto rounded-lg bg-gray-900 px-3.5 py-1.5 font-medium text-white disabled:opacity-40"
            >
              {busy ? "생성 중…" : `✨ 빈 섹션 ${missing}개 생성`}
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            참조 제품 사진:
            {refThumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={refThumb} alt="참조 제품 사진" className="h-6 w-6 rounded object-cover" />
            ) : (
              <span className="text-amber-700">없음 (채팅에 제품 사진을 올리면 모양을 맞춰 생성해요)</span>
            )}
          </span>
          {settings.demo ? (
            <span className="text-amber-700">데모 모드: OPENAI_API_KEY가 없어 자리표시 이미지를 만듭니다.</span>
          ) : (
            <span className={overBudget ? "font-semibold text-red-600" : ""}>
              이번 달 예상 사용 ${spentUsd.toFixed(2)} / 상한 ${settings.monthlyBudgetUsd}
              {overBudget && " · 상한에 도달해 생성이 막혔어요"}
            </span>
          )}
          {!settings.demo && <span>모델 {settings.model}</span>}
        </div>
      </div>

      {planned &&
        plan.sections.map((s, i) => (
          <ImageCard
            key={s.id}
            index={i}
            section={s}
            dna={plan.productDNA}
            hasReference={Boolean(refThumb)}
            blocked={overBudget}
            onSet={(patch) => setImage(s.id, patch)}
            onGenerate={() => props.onGenerate(s.id, quality)}
            onUpload={(file, source) => props.onUpload(s.id, file, source)}
            onRemove={() => props.onRemove(s.id)}
            regenerating={props.regenerating.includes(s.id)}
            onRegenerate={(instruction) => props.onRegenerate(s.id, instruction)}
          />
        ))}

      {planned && (
        <p className="px-1 text-xs leading-relaxed text-gray-400">
          예상 비용은 환경 변수 IMAGE_PRICE_USD의 1장당 금액으로 계산한 값이에요. 실제 청구액은 OpenAI 대시보드에서 확인하고, 확실한 상한은
          OpenAI 프로젝트 예산 한도로 걸어 두세요.
        </p>
      )}
    </div>
  );
}

function ImageCard({
  index,
  section,
  dna,
  hasReference,
  blocked,
  onSet,
  onGenerate,
  onUpload,
  onRemove,
  regenerating,
  onRegenerate,
}: {
  index: number;
  section: PlanSection;
  dna: EditablePlan["productDNA"];
  hasReference: boolean;
  blocked: boolean;
  onSet: (patch: Partial<SectionImage>) => void;
  onGenerate: () => void;
  onUpload: (file: File, source: "dropshot" | "upload") => void;
  onRemove: () => void;
  regenerating: boolean;
  onRegenerate: (instruction: string) => void;
}) {
  const image = section.image;
  const [asking, setAsking] = useState(false);
  const [instruction, setInstruction] = useState("");
  const url = useImageUrl(image?.imageId);
  const [showPrompts, setShowPrompts] = useState(false);
  const [copied, setCopied] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [uploadSource, setUploadSource] = useState<"dropshot" | "upload">("upload");
  if (!image) return null;

  const none = image.shotType === "이미지 없음";
  const generating = image.status === "generating";

  async function copyDropshot() {
    try {
      await navigator.clipboard.writeText(dropshotPromptWithDNA(image!.dropshotPrompt, dna));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      alert("복사하지 못했어요. 프롬프트를 직접 선택해 복사해 주세요.");
    }
  }

  function pickUpload(source: "dropshot" | "upload") {
    setUploadSource(source);
    uploadRef.current?.click();
  }

  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-brand">{String(index + 1).padStart(2, "0")}</span>
        <h3 className="text-sm font-bold">{section.name}</h3>
        <select
          value={image.shotType}
          onChange={(e) => onSet({ shotType: e.target.value as SectionImage["shotType"] })}
          className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-xs"
          aria-label="컷 종류"
        >
          {SHOT_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {!none && (
          <select
            value={image.aspect}
            onChange={(e) => {
              const aspect = e.target.value as Aspect;
              if (!image.brief) return onSet({ aspect });
              const prompt = briefToPrompt(image.brief, aspect);
              onSet({ aspect, gptPrompt: prompt, dropshotPrompt: prompt });
            }}
            className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-xs"
            aria-label="비율"
          >
            {(Object.keys(ASPECT_LABEL) as Aspect[]).map((a) => (
              <option key={a} value={a}>
                {ASPECT_LABEL[a]}
              </option>
            ))}
          </select>
        )}
        <button
          onClick={() => setAsking((v) => !v)}
          disabled={regenerating}
          className="ml-auto rounded-md border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          title="이 섹션의 이미지 프롬프트만 다시 설계합니다 (만든 이미지는 그대로)"
        >
          {regenerating ? "프롬프트 만드는 중…" : "↻ 프롬프트 다시 만들기"}
        </button>
      </div>
      {asking && !regenerating && (
        <div className="mt-2 flex gap-1.5" data-regenerate-ask>
          <input
            autoFocus
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                onRegenerate(instruction.trim());
                setAsking(false);
                setInstruction("");
              }
            }}
            placeholder="바꾸고 싶은 점 (비워도 됨) 예: 더 따뜻한 오후 햇살, 위에서 내려다보는 구도"
            aria-label="프롬프트 요청"
            className={`${field} flex-1`}
          />
          <button
            onClick={() => {
              onRegenerate(instruction.trim());
              setAsking(false);
              setInstruction("");
            }}
            className="shrink-0 rounded-md bg-gray-900 px-3 text-xs font-medium text-white"
          >
            다시 만들기
          </button>
        </div>
      )}
      <textarea
        className={`${field} mt-2 resize-y text-gray-700`}
        rows={2}
        value={image.concept}
        onChange={(e) => onSet({ concept: e.target.value })}
        aria-label="연출 설명"
      />

      {!none && (
        <>
          <div className="mt-3 flex gap-3">
            <div className="relative flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50 text-center text-[11px] text-gray-400">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={`${section.name} 이미지`} className="h-full w-full object-cover" />
              ) : generating ? (
                <span className="animate-pulse">생성 중…</span>
              ) : (
                <span>이미지 없음</span>
              )}
              {url && image.source && (
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 py-0.5 text-[10px] text-white">
                  {SOURCE_LABEL[image.source]}
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs">
              <button
                onClick={onGenerate}
                disabled={generating || blocked}
                className="rounded-md bg-gray-900 px-2.5 py-1.5 font-medium text-white disabled:opacity-40"
              >
                {generating ? "생성 중…" : url ? "↻ GPT Image로 다시 생성" : "✨ GPT Image로 생성"}
              </button>
              <div className="flex gap-1.5">
                <button
                  onClick={copyDropshot}
                  className="flex-1 rounded-md border border-gray-300 px-2 py-1.5 hover:bg-gray-50"
                  title="제품 DNA가 붙은 한국어 프롬프트를 복사합니다"
                >
                  {copied ? "✓ 복사됨" : "드롭샷 프롬프트 복사"}
                </button>
                <a
                  href={DROPSHOT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-gray-300 px-2 py-1.5 hover:bg-gray-50"
                >
                  드롭샷 열기 ↗
                </a>
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => pickUpload("dropshot")} className="flex-1 rounded-md border border-gray-300 px-2 py-1.5 hover:bg-gray-50">
                  드롭샷 결과 올리기
                </button>
                <button onClick={() => pickUpload("upload")} className="flex-1 rounded-md border border-gray-300 px-2 py-1.5 hover:bg-gray-50">
                  직접 업로드
                </button>
              </div>
              <div className="flex items-center gap-3 text-gray-500">
                <label className={`flex items-center gap-1 ${hasReference ? "" : "opacity-50"}`}>
                  <input
                    type="checkbox"
                    checked={hasReference && image.useReference}
                    disabled={!hasReference}
                    onChange={(e) => onSet({ useReference: e.target.checked })}
                  />
                  제품 사진 참조
                </label>
                <button onClick={() => setShowPrompts((v) => !v)} className="hover:text-gray-800">
                  {showPrompts ? "프롬프트 닫기" : image.brief ? "프롬프트 설계 보기" : "프롬프트 보기"}
                </button>
                {url && (
                  <button onClick={onRemove} className="ml-auto hover:text-red-600">
                    이미지 빼기
                  </button>
                )}
              </div>
              {image.error && <p className="text-red-600">{image.error}</p>}
            </div>
          </div>
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file, uploadSource);
              e.target.value = "";
            }}
          />

          {showPrompts && (
            <div className="mt-3 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3" data-prompt-panel>
              {image.brief ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-gray-600">프롬프트 설계 (15단계)</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">칸을 고치면 아래 최종 프롬프트가 바로 다시 만들어져요. 비운 칸은 빠져요.</p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2" data-brief>
                    {BRIEF_FIELDS.map((f) => {
                      const list = f.key === "preserve" || f.key === "exclude";
                      const value = list ? (image.brief![f.key] as string[]).join("\n") : (image.brief![f.key] as string);
                      return (
                        <label key={f.key} className="block text-[11px] font-semibold text-gray-600">
                          <span className="text-brand">{f.no}</span> {f.label}
                          <span className="ml-1 font-normal text-gray-400">{f.hint}</span>
                          <textarea
                            className={`${field} mt-0.5 resize-y font-normal`}
                            rows={2}
                            value={value}
                            aria-label={`${f.no} ${f.label}`}
                            onChange={(e) => {
                              const v = e.target.value;
                              const brief = {
                                ...image.brief!,
                                [f.key]: list ? v.split("\n").map((x) => x.trim()).filter(Boolean) : v,
                              };
                              const prompt = briefToPrompt(brief, image.aspect);
                              onSet({ brief, gptPrompt: prompt, dropshotPrompt: prompt });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                  {image.assumptions && image.assumptions.length > 0 && (
                    <div className="rounded-md bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800" data-assumptions>
                      <b>정해 둔 가정</b> (다르면 위 칸을 고쳐 주세요)
                      <ul className="mt-0.5 list-disc pl-4">
                        {image.assumptions.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <label className="block text-xs font-semibold text-gray-600">
                    최종 프롬프트 (GPT Image · 드롭샷 공통)
                    <textarea
                      className={`${field} mt-1 resize-y font-normal`}
                      rows={8}
                      value={image.gptPrompt}
                      onChange={(e) => onSet({ gptPrompt: e.target.value, dropshotPrompt: e.target.value })}
                      data-final-prompt
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block text-xs font-semibold text-gray-600">
                    GPT Image 프롬프트
                    <textarea
                      className={`${field} mt-1 resize-y font-normal`}
                      rows={4}
                      value={image.gptPrompt}
                      onChange={(e) => onSet({ gptPrompt: e.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-600">
                    드롭샷 프롬프트 (한국어)
                    <textarea
                      className={`${field} mt-1 resize-y font-normal`}
                      rows={3}
                      value={image.dropshotPrompt}
                      onChange={(e) => onSet({ dropshotPrompt: e.target.value })}
                    />
                  </label>
                  <p className="text-[11px] text-gray-500">예전 방식으로 기획된 섹션이에요. 위의 <b>기획 다시 하기</b>를 누르면 15단계 설계로 바뀌어요.</p>
                </>
              )}
              <p className="text-[11px] leading-relaxed text-gray-500">
                {dna
                  ? "생성·복사할 때 제품 DNA(형태·색상·소재·로고·유지할 디테일)가 프롬프트 끝에 자동으로 붙습니다."
                  : "제품 DNA가 없어요. 채팅에 제품 사진을 올리고 기획안을 다시 만들면 제품 모양을 고정할 수 있어요."}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
