"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DetailPage from "./DetailPage";
import TeamAvatar from "./TeamAvatar";
import { TEAM } from "@/lib/team";
import { fileToBase64, prepareImage } from "@/lib/files";
import {
  COLOR_KEYS,
  FIELDS,
  FIELD_GROUPS,
  applyGuideToTemplate,
  displayValue,
  effectiveGuide,
  guideLogo,
  guideTemplateId,
  normalizeColor,
  type FieldKey,
  type Guide,
  type GuideChange,
  type GuideContent,
  type GuideSummary,
} from "@/lib/guides";
import { saveImage, useImageUrl } from "@/lib/imagedb";
import type { Category } from "@/lib/presets";
import type { EditablePlan } from "@/lib/schemas";
import { uploadImages } from "@/lib/sync";
import { getTemplate, type TemplateId } from "@/lib/templates";

// 디자인 시스템 가이드 관리: 브랜드 · 제품 시리즈별 가이드를 챗봇이나 직접 편집으로 만들고 고칩니다.

interface Props {
  category: Category;
  templateId: TemplateId;
  onClose: () => void;
  /** 가이드가 바뀌었을 때 (작업 화면 갱신용) */
  onChanged: () => void;
}

type Proposal = { changes: GuideChange[]; before: unknown[]; rejected: { change: GuideChange; reason: string }[]; state: "open" | "applied" | "cancelled" };
type ChatMessage = { role: "user" | "assistant"; content: string; proposal?: Proposal; file?: string };

const field = "w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-sm outline-none focus:border-brand";
const clone = (c: GuideContent): GuideContent => JSON.parse(JSON.stringify(c));
const when = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 미리보기용 샘플 페이지 */
function samplePlan(g: GuideContent | null): EditablePlan {
  const must = g?.voice.mustUse[0];
  return {
    productName: "샘플 제품",
    oneLiner: "디자인 가이드 미리보기",
    usps: [],
    target: "",
    priceAndOptions: "",
    tone: "",
    facts: [],
    productDNA: null,
    missing: [],
    sections: [
      {
        id: "g1",
        name: "인트로",
        goal: "",
        keyMessage: "",
        materials: [],
        copy: { headline: must ? `${must}, 매일의 기준` : "매일 쓰고 싶은 이유", subhead: "가이드의 색·글자 크기·정렬이 이렇게 보여요", body: "본문은 이런 색과 크기로 들어가요. 말투·금지어는 카피를 만들 때 적용돼요.", bullets: [] },
      },
      {
        id: "g2",
        name: "특징",
        goal: "",
        keyMessage: "",
        materials: [],
        copy: { headline: "핵심 특징", subhead: "포인트 상자와 불릿 모양", body: "섹션 라벨은 포인트 색으로 표시돼요.", bullets: ["첫 번째 포인트", "두 번째 포인트"] },
      },
    ],
  };
}

export default function GuideManager({ category, templateId, onClose, onChanged }: Props) {
  const [guides, setGuides] = useState<GuideSummary[] | null>(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [full, setFull] = useState<Guide | null>(null);
  const [tab, setTab] = useState<"chat" | "edit" | "history">("chat");
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});
  const [busy, setBusy] = useState(false);

  async function loadList(select?: string) {
    try {
      const res = await fetch("/api/guides");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.storage === false) throw new Error("가이드를 저장하려면 서버 저장소(Vercel Blob)가 필요해요.");
      setGuides(data.guides);
      const next = select ?? selectedId;
      if (next && data.guides.some((g: GuideSummary) => g.id === next)) setSelectedId(next);
      else setSelectedId(data.guides[0]?.id ?? "");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "가이드를 불러오지 못했어요.");
      setGuides([]);
    }
  }

  useEffect(() => {
    void loadList();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) return setFull(null);
    let alive = true;
    fetch(`/api/guides/${selectedId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => alive && setFull(g))
      .catch(() => alive && setFull(null));
    return () => {
      alive = false;
    };
  }, [selectedId, guides]);

  /** 저장 후: 목록·선택 가이드 갱신 + 작업 화면에 알림 */
  function updated(g: Guide) {
    setFull(g);
    setGuides((list) => list?.map((x) => (x.id === g.id ? { ...g, versions: g.history?.length ?? 0 } : x)) ?? list);
    onChanged();
  }

  async function create(kind: "brand" | "series", brandId?: string) {
    const name = prompt(kind === "brand" ? "브랜드 이름" : "제품 시리즈 이름")?.trim();
    if (!name) return;
    setError("");
    const res = await fetch("/api/guides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, name, brandId }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "만들지 못했어요.");
    await loadList(data.id);
    setTab("chat");
    onChanged();
  }

  async function rename(g: GuideSummary) {
    const name = prompt("새 이름", g.name)?.trim();
    if (!name || name === g.name) return;
    const res = await fetch(`/api/guides/${g.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "이름을 바꾸지 못했어요.");
    updated(data.guide);
  }

  async function remove(g: GuideSummary) {
    const series = guides?.filter((x) => x.brandId === g.id) ?? [];
    const extra = series.length ? `\n이 브랜드의 시리즈 ${series.length}개(${series.map((s) => s.name).join(", ")})도 함께 지워져요.` : "";
    if (!confirm(`"${g.name}" 가이드를 지울까요? 되돌릴 수 없어요.${extra}`)) return;
    const res = await fetch(`/api/guides/${g.id}`, { method: "DELETE" });
    if (!res.ok) return setError("지우지 못했어요.");
    await loadList("");
    onChanged();
  }

  const brands = (guides ?? []).filter((g) => g.kind === "brand");
  const selected = guides?.find((g) => g.id === selectedId) ?? null;
  const brandOf = selected?.kind === "series" ? (guides?.find((g) => g.id === selected.brandId) ?? null) : null;
  const effective = useMemo(() => (guides ? effectiveGuide(guides, selectedId) : null), [guides, selectedId]);

  return (
    <div className="fixed inset-0 z-50 flex bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-label="디자인 가이드"
        className="m-auto flex h-full w-full max-w-7xl flex-col bg-gray-50 shadow-xl lg:h-[92vh] lg:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-gray-200 bg-white px-5 py-3 lg:rounded-t-2xl">
          <TeamAvatar id="guide" size={30} />
          <h2 className="font-bold">디자인 가이드 <span className="text-xs font-normal text-gray-500">· 담당 {TEAM.guide.name}</span></h2>
          <p className="hidden text-xs text-gray-500 sm:block">브랜드 · 제품 시리즈별 색 · 글꼴 · 말투 · 이미지 · 섹션 규칙. 작업에서 고르면 상세페이지에 자동으로 들어가요.</p>
          <button onClick={onClose} className="ml-auto px-2 py-1 text-gray-500 hover:text-gray-800" aria-label="닫기">
            ✕
          </button>
        </div>
        {error && <p className="mx-5 mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* 목록 */}
          <nav className="max-h-56 shrink-0 overflow-y-auto border-b border-gray-200 bg-white p-3 lg:max-h-none lg:w-60 lg:border-b-0 lg:border-r" aria-label="가이드 목록">
            <button onClick={() => void create("brand")} className="mb-2 w-full rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white">
              + 브랜드
            </button>
            {guides === null ? (
              <p className="text-sm text-gray-500">불러오는 중…</p>
            ) : brands.length === 0 ? (
              <p className="mt-4 text-center text-xs leading-relaxed text-gray-500">아직 가이드가 없어요.<br />브랜드를 먼저 만들고, 그 아래에 제품 시리즈를 더하세요.</p>
            ) : (
              <ul className="space-y-1">
                {brands.map((b) => (
                  <li key={b.id}>
                    <button
                      onClick={() => setSelectedId(b.id)}
                      className={`w-full truncate rounded-md px-2.5 py-1.5 text-left text-sm font-semibold ${selectedId === b.id ? "bg-brand-soft text-brand" : "hover:bg-gray-50"}`}
                    >
                      {b.name}
                    </button>
                    <ul className="ml-3 border-l border-gray-200 pl-2">
                      {(guides ?? [])
                        .filter((s) => s.brandId === b.id)
                        .map((s) => (
                          <li key={s.id}>
                            <button
                              onClick={() => setSelectedId(s.id)}
                              className={`w-full truncate rounded-md px-2 py-1 text-left text-sm ${selectedId === s.id ? "bg-brand-soft text-brand" : "text-gray-700 hover:bg-gray-50"}`}
                            >
                              {s.name}
                            </button>
                          </li>
                        ))}
                      <li>
                        <button onClick={() => void create("series", b.id)} className="px-2 py-1 text-xs text-gray-500 hover:text-gray-800">
                          + 시리즈
                        </button>
                      </li>
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </nav>

          {/* 선택한 가이드 */}
          {selected && full && full.id === selected.id ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-5 py-2.5">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${selected.kind === "brand" ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700"}`}>
                  {selected.kind === "brand" ? "브랜드" : "시리즈"}
                </span>
                <h3 className="font-bold" data-guide-title>
                  {brandOf ? `${brandOf.name} › ` : ""}
                  {selected.name}
                </h3>
                {brandOf && <span className="text-xs text-gray-500">비워 둔 항목은 브랜드 값을 따라요</span>}
                <div className="ml-auto flex gap-1 text-xs">
                  <button onClick={() => void rename(selected)} className="rounded-md border border-gray-300 px-2 py-1 hover:bg-gray-50">
                    이름 바꾸기
                  </button>
                  <button onClick={() => void remove(selected)} className="rounded-md px-2 py-1 text-gray-400 hover:text-red-600">
                    삭제
                  </button>
                </div>
              </div>
              <div className="flex gap-1 border-b border-gray-200 bg-white px-5 py-1.5">
                {(
                  [
                    ["chat", "💬 챗봇"],
                    ["edit", "직접 편집"],
                    ["history", `기록 ${full.history?.length ? `(${full.history.length})` : ""}`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`rounded-md px-3 py-1 text-sm ${tab === id ? "bg-gray-900 font-medium text-white" : "text-gray-600 hover:bg-gray-100"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex min-h-0 flex-1">
                <div className="min-w-0 flex-1 overflow-y-auto p-5">
                  {tab === "chat" ? (
                    <GuideChat
                      guide={full}
                      brand={brandOf}
                      messages={chats[full.id] ?? []}
                      setMessages={(fn) => setChats((c) => ({ ...c, [full.id]: fn(c[full.id] ?? []) }))}
                      busy={busy}
                      setBusy={setBusy}
                      onUpdated={updated}
                    />
                  ) : tab === "edit" ? (
                    <GuideEditor key={full.id} guide={full} brand={brandOf} onUpdated={updated} />
                  ) : (
                    <GuideHistory guide={full} onUpdated={updated} />
                  )}
                </div>
                <aside className="hidden w-[330px] shrink-0 overflow-y-auto border-l border-gray-200 bg-gray-100 p-4 xl:block">
                  <p className="mb-2 text-xs font-semibold text-gray-600">미리보기 {brandOf && "(브랜드 + 시리즈)"}</p>
                  <MiniPreview category={category} templateId={templateId} content={effective?.content ?? null} />
                </aside>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-gray-500">
              {guides?.length ? "왼쪽에서 가이드를 고르세요." : "브랜드를 만들면 여기서 챗봇과 대화하며 가이드를 채울 수 있어요."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- 미리보기 ----------

function MiniPreview({ category, templateId, content }: { category: Category; templateId: TemplateId; content: GuideContent | null }) {
  const width = 860;
  const scale = 298 / width;
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const template = applyGuideToTemplate(getTemplate(guideTemplateId(content, templateId)), content);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="overflow-hidden rounded-md bg-white shadow-sm" style={{ height: height * scale || undefined }} data-guide-preview>
      <div ref={ref} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <DetailPage
          plan={samplePlan(content)}
          category={category}
          template={template}
          width={width}
          editable={false}
          onChange={() => undefined}
          logo={guideLogo(content)}
        />
      </div>
    </div>
  );
}

// ---------- 챗봇 ----------

function GuideChat({
  guide,
  brand,
  messages,
  setMessages,
  busy,
  setBusy,
  onUpdated,
}: {
  guide: Guide;
  brand: GuideSummary | null;
  messages: ChatMessage[];
  setMessages: (fn: (m: ChatMessage[]) => ChatMessage[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onUpdated: (g: Guide) => void;
}) {
  const [input, setInput] = useState("");
  const [file, setFile] = useState<{ name: string; mediaType: string; data: string } | null>(null);
  const [fileError, setFileError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function pick(f: File) {
    setFileError("");
    if (f.size > 4 * 1024 * 1024) return setFileError("파일은 4MB까지 올릴 수 있어요.");
    if (f.type === "application/pdf") return setFile({ name: f.name, mediaType: f.type, data: await fileToBase64(f) });
    if (f.type.startsWith("image/")) {
      const img = await prepareImage(f);
      return setFile({ name: f.name, mediaType: img.mediaType, data: img.data });
    }
    setFileError("PDF나 이미지만 올릴 수 있어요.");
  }

  async function send() {
    const text = input.trim() || (file ? "첨부한 가이드 자료를 읽고 우리 가이드에 반영할 수정안을 만들어 주세요." : "");
    if (!text || busy) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text, file: file?.name }];
    setMessages(() => next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/guides/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guideId: guide.id,
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          file: file ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFile(null);
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.reply,
          proposal:
            data.changes.length || data.rejected.length
              ? {
                  changes: data.changes,
                  // 적용 뒤에도 "바꾸기 전 → 바꾼 뒤"가 보이게, 제안을 받은 때의 값을 기억
                  before: (data.changes as GuideChange[]).map((c) => FIELDS[c.field].get(guide.content)),
                  rejected: data.rejected,
                  state: "open",
                }
              : undefined,
        },
      ]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${err instanceof Error && err.message ? err.message : "답을 받지 못했어요."}` }]);
    } finally {
      setBusy(false);
    }
  }

  async function apply(index: number, proposal: Proposal) {
    const request = [...messages.slice(0, index)].reverse().find((m) => m.role === "user")?.content ?? "챗봇 수정안";
    setBusy(true);
    try {
      const res = await fetch(`/api/guides/${guide.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes: proposal.changes, summary: `챗봇: ${request.slice(0, 80)}` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onUpdated(data.guide);
      setMessages((m) => m.map((x, i) => (i === index && x.proposal ? { ...x, proposal: { ...x.proposal, state: "applied" } } : x)));
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: `⚠️ 적용하지 못했어요: ${err instanceof Error ? err.message : ""}` }]);
    } finally {
      setBusy(false);
    }
  }

  const cancel = (index: number) =>
    setMessages((m) => m.map((x, i) => (i === index && x.proposal ? { ...x, proposal: { ...x.proposal, state: "cancelled" } } : x)));

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col" data-guide-chat>
      <div className="flex-1 space-y-3">
        {messages.length === 0 && (
          <div className="rounded-xl bg-white p-4 text-sm leading-relaxed text-gray-600 shadow-sm ring-1 ring-black/5">
            <p className="flex items-center gap-2 font-semibold text-gray-800">
              <TeamAvatar id="guide" size={30} />
              {TEAM.guide.name}: &ldquo;{TEAM.guide.line}&rdquo;
            </p>
            <p className="mt-2 font-semibold text-gray-800">말로 가이드를 고쳐요</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              <li>&quot;포인트 색을 더 진한 남색으로, 제목은 조금 더 굵게&quot;</li>
              <li>&quot;금지어에 &apos;최저가&apos;, &apos;무조건&apos; 추가해 줘&quot;</li>
              <li>&quot;모든 상세페이지 끝에 &apos;브랜드 스토리&apos; 섹션 넣어 줘&quot;</li>
              {brand && <li>&quot;이 시리즈만 배경을 연한 민트로&quot; (나머지는 {brand.name} 가이드를 따라요)</li>}
              <li>📎 기존 브랜드 가이드 PDF·이미지를 올리면 초안을 만들어 줘요</li>
            </ul>
            <p className="mt-2 text-xs text-gray-400">바뀌는 점을 먼저 보여 주고, 적용을 눌러야 저장돼요.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex items-start gap-2"}>
            {m.role === "assistant" && <TeamAvatar id="guide" size={30} className="mt-0.5" />}
            <div className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-gray-900 text-white" : "bg-white shadow-sm ring-1 ring-black/5"}`}>
              {m.file && <p className="mb-1 text-xs opacity-70">📎 {m.file}</p>}
              <p className="whitespace-pre-wrap">{m.content}</p>
              {m.proposal && <ProposalCard guide={guide} proposal={m.proposal} busy={busy} onApply={() => void apply(i, m.proposal!)} onCancel={() => cancel(i)} />}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-gray-400">생각하는 중…</p>}
        <div ref={bottomRef} />
      </div>
      <div className="sticky bottom-0 mt-3 bg-gray-50 pt-2">
        {(file || fileError) && (
          <p className={`mb-1 text-xs ${fileError ? "text-red-600" : "text-gray-600"}`}>
            {fileError || `📎 ${file!.name}`}
            {file && (
              <button onClick={() => setFile(null)} className="ml-2 text-gray-400 underline">
                빼기
              </button>
            )}
          </p>
        )}
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) void pick(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button onClick={() => fileRef.current?.click()} className="rounded-lg border border-gray-300 bg-white px-2.5 text-sm" aria-label="가이드 자료 첨부">
            📎
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            rows={2}
            placeholder="가이드를 어떻게 고칠까요?"
            className="flex-1 resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button onClick={() => void send()} disabled={busy || (!input.trim() && !file)} className="rounded-lg bg-gray-900 px-4 text-sm font-medium text-white disabled:opacity-40">
            보내기
          </button>
        </div>
      </div>
    </div>
  );
}

function ProposalCard({ guide, proposal, busy, onApply, onCancel }: { guide: Guide; proposal: Proposal; busy: boolean; onApply: () => void; onCancel: () => void }) {
  return (
    <div className="mt-2.5 space-y-1.5 border-t border-gray-100 pt-2.5" data-proposal>
      {proposal.changes.map((c, i) => {
        const def = FIELDS[c.field];
        const now = i in proposal.before ? proposal.before[i] : def.get(guide.content);
        const after =
          c.op === "clear" ? "(비움)" : c.op === "add" ? `+ ${c.value}` : c.op === "remove" ? `− ${c.value}` : displayValue(c.field, c.value);
        return (
          <div key={i} className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs">
            <p className="font-medium text-gray-800">{def.label}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-gray-600">
              {def.kind !== "list" && (
                <>
                  <Value field={c.field} value={now} />
                  <span>→</span>
                </>
              )}
              <b className="text-gray-900">{def.kind === "color" && c.op === "set" ? <Value field={c.field} value={c.value} /> : after}</b>
            </p>
            {c.reason && <p className="mt-0.5 text-gray-400">{c.reason}</p>}
          </div>
        );
      })}
      {proposal.rejected.map((r, i) => (
        <p key={`r${i}`} className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
          적용할 수 없음: {FIELDS[r.change.field]?.label ?? r.change.field} — {r.reason}
        </p>
      ))}
      {proposal.changes.length > 0 &&
        (proposal.state === "open" ? (
          <div className="flex gap-2 pt-1">
            <button onClick={onApply} disabled={busy} className="rounded-md bg-gray-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-40">
              적용 ({proposal.changes.length})
            </button>
            <button onClick={onCancel} className="rounded-md border border-gray-300 px-3 py-1 text-xs">
              취소
            </button>
          </div>
        ) : (
          <p className={`text-xs font-medium ${proposal.state === "applied" ? "text-emerald-700" : "text-gray-400"}`}>
            {proposal.state === "applied" ? "✓ 적용했어요" : "취소했어요"}
          </p>
        ))}
    </div>
  );
}

function Value({ field: key, value }: { field: FieldKey; value: unknown }) {
  if (FIELDS[key].kind === "color" && typeof value === "string" && value) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3 w-3 rounded-sm ring-1 ring-black/10" style={{ background: value }} />
        {value}
      </span>
    );
  }
  return <span>{displayValue(key, value)}</span>;
}

// ---------- 직접 편집 ----------

function GuideEditor({ guide, brand, onUpdated }: { guide: Guide; brand: GuideSummary | null; onUpdated: (g: Guide) => void }) {
  const [draft, setDraft] = useState<GuideContent>(() => clone(guide.content));
  /** 목록 칸은 줄바꿈으로 입력 */
  const [lists, setLists] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      FIELD_GROUPS.flatMap((g) => g.fields)
        .filter((k) => FIELDS[k].kind === "list")
        .map((k) => [k, ((FIELDS[k].get(guide.content) as string[]) ?? []).join("\n")]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const inherited = brand ? brand.content : null;

  const set = (key: FieldKey, value: unknown) => {
    setDraft((d) => {
      const next = clone(d);
      FIELDS[key].set(next, value === "" ? undefined : value);
      return next;
    });
    setDirty(true);
  };

  async function save() {
    const content = clone(draft);
    for (const [key, text] of Object.entries(lists)) FIELDS[key as FieldKey].set(content, text.split("\n").map((s) => s.trim()).filter(Boolean));
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/guides/${guide.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, summary: "직접 편집" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onUpdated(data.guide);
      setMessage({ ok: true, text: "저장했어요." });
      setDirty(false);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error && err.message ? err.message : "저장하지 못했어요." });
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(file: File) {
    try {
      const img = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
      if (!/^data:image\/(png|jpeg|webp|svg\+xml);/.test(img)) throw new Error("PNG·JPG·WEBP·SVG만 올릴 수 있어요.");
      if (file.size > 4 * 1024 * 1024) throw new Error("로고 파일은 4MB까지예요.");
      const id = await saveImage(img, `logo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
      await uploadImages([id]);
      setDraft((d) => ({ ...d, imagery: { ...d.imagery, logoImageId: id, logoPosition: d.imagery.logoPosition ?? "top" } }));
      setDirty(true);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "로고를 올리지 못했어요." });
    }
  }

  const placeholderOf = (key: FieldKey) => {
    if (!inherited) return FIELDS[key].hint ?? "";
    const v = FIELDS[key].get(inherited);
    return `브랜드: ${displayValue(key, v)}`;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4" data-guide-editor>
      {FIELD_GROUPS.map((group) => (
        <section key={group.title} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-black/5">
          <h4 className="mb-3 text-sm font-bold">{group.title}</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {group.fields.map((key) => {
              const def = FIELDS[key];
              const value = def.get(draft);
              const wide = def.kind === "list" || (def.kind === "text" && key !== "visual.fontNote");
              return (
                <label key={key} className={`flex flex-col gap-1 text-xs text-gray-500 ${wide ? "sm:col-span-2" : ""}`}>
                  {def.label}
                  {def.kind === "color" ? (
                    <ColorInput value={(value as string) ?? ""} placeholder={inherited ? placeholderOf(key) : "비우면 템플릿 값"} onChange={(v) => set(key, v)} label={def.label} />
                  ) : def.kind === "enum" ? (
                    <select value={(value as string) ?? ""} onChange={(e) => set(key, e.target.value)} className={field} aria-label={def.label}>
                      <option value="">{inherited ? `(${placeholderOf(key)})` : "(정하지 않음)"}</option>
                      {def.options!.map((o) => (
                        <option key={o} value={o}>
                          {def.optionLabels?.[o] ?? o}
                        </option>
                      ))}
                    </select>
                  ) : def.kind === "number" ? (
                    <input
                      type="number"
                      min={def.min}
                      max={def.max}
                      step={def.step}
                      value={(value as number | undefined) ?? ""}
                      placeholder={placeholderOf(key)}
                      onChange={(e) => set(key, e.target.value === "" ? undefined : Number(e.target.value))}
                      className={field}
                      aria-label={def.label}
                    />
                  ) : def.kind === "list" ? (
                    <textarea
                      rows={3}
                      value={lists[key] ?? ""}
                      placeholder={`한 줄에 하나씩${inherited ? ` · ${placeholderOf(key)}` : def.hint ? ` · ${def.hint}` : ""}`}
                      onChange={(e) => {
                        setLists((l) => ({ ...l, [key]: e.target.value }));
                        setDirty(true);
                      }}
                      className={`${field} resize-y`}
                      aria-label={def.label}
                    />
                  ) : (
                    <input value={(value as string) ?? ""} placeholder={placeholderOf(key)} onChange={(e) => set(key, e.target.value)} className={field} aria-label={def.label} />
                  )}
                </label>
              );
            })}
            {group.title.startsWith("로고") && (
              <LogoField
                imageId={draft.imagery.logoImageId}
                onUpload={(f) => void uploadLogo(f)}
                onRemove={() => {
                  setDraft((d) => ({ ...d, imagery: { ...d.imagery, logoImageId: undefined } }));
                  setDirty(true);
                }}
              />
            )}
          </div>
        </section>
      ))}
      <div className="sticky bottom-0 flex items-center gap-2 bg-gray-50 py-2">
        {message && <p className={`text-xs ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>}
        {dirty && !message && <p className="text-xs text-amber-700">저장하지 않은 변경이 있어요</p>}
        <button onClick={() => void save()} disabled={saving || !dirty} className="ml-auto rounded-lg bg-gray-900 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40">
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>
    </div>
  );
}

function ColorInput({ value, placeholder, onChange, label }: { value: string; placeholder: string; onChange: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
  }, [value]);
  return (
    <div className="flex items-center gap-1.5">
      <input type="color" value={normalizeColor(value) ?? "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 shrink-0 cursor-pointer rounded border border-gray-300" aria-label={`${label} 고르기`} />
      <input
        value={text}
        placeholder={placeholder || "#RRGGBB"}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (!text.trim()) return onChange("");
          const c = normalizeColor(text);
          if (c) onChange(c);
          else setText(value);
        }}
        className={field}
        aria-label={label}
      />
      {value && (
        <button onClick={() => onChange("")} className="shrink-0 text-gray-400 hover:text-gray-700" aria-label={`${label} 비우기`} type="button">
          ✕
        </button>
      )}
    </div>
  );
}

function LogoField({ imageId, onUpload, onRemove }: { imageId?: string; onUpload: (f: File) => void; onRemove: () => void }) {
  const url = useImageUrl(imageId);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1 text-xs text-gray-500 sm:col-span-2">
      로고 파일 (투명 배경 PNG·SVG 권장)
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="로고" className="h-10 max-w-[160px] rounded border border-gray-200 bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:12px_12px] object-contain p-1" /> : <span className="text-gray-400">없음</span>}
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) onUpload(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <button type="button" onClick={() => ref.current?.click()} className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50">
          {imageId ? "바꾸기" : "올리기"}
        </button>
        {imageId && (
          <button type="button" onClick={onRemove} className="text-xs text-gray-400 hover:text-red-600">
            빼기
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- 기록 ----------

function GuideHistory({ guide, onUpdated }: { guide: Guide; onUpdated: (g: Guide) => void }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function restore(at: string) {
    if (!confirm("이 시점의 내용으로 되돌릴까요? 지금 내용도 기록에 남아요.")) return;
    setBusy(at);
    setError("");
    try {
      const res = await fetch(`/api/guides/${guide.id}/restore`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onUpdated(data.guide);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "되돌리지 못했어요.");
    } finally {
      setBusy("");
    }
  }
  const history = guide.history ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-2" data-guide-history>
      <p className="text-xs text-gray-500">고칠 때마다 고치기 전 내용이 남아요 (최근 30개). 마지막 수정: {when(guide.updatedAt)}</p>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {history.length === 0 ? (
        <p className="mt-6 text-center text-sm text-gray-500">아직 기록이 없어요.</p>
      ) : (
        history.map((v, i) => (
          <div key={v.at + i} data-guide-version className="flex items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-sm shadow-sm ring-1 ring-black/5">
            <div className="min-w-0 flex-1">
              <p className="truncate">“{v.summary}” 하기 전</p>
              <p className="text-xs text-gray-400">{when(v.at)} 내용 · 색 {COLOR_KEYS.filter((k) => v.content.visual.colors[k]).length}개 · 금지어 {v.content.voice.avoid.length}개</p>
            </div>
            <button onClick={() => void restore(v.at)} disabled={Boolean(busy)} className="shrink-0 rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50 disabled:opacity-40">
              {busy === v.at ? "…" : "이 내용으로 되돌리기"}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

