"use client";

import { useEffect, useRef, useState } from "react";
import CopyEditor from "./CopyEditor";
import Markdown from "./Markdown";
import PlanEditor from "./PlanEditor";
import Preview from "./Preview";
import { demoReply } from "@/lib/demo";
import { MAX_DOC_BYTES, fileToBase64, kindOf, prepareImage } from "@/lib/files";
import { CATEGORIES, CHANNELS, getCategory, getChannel, type CategoryId, type ChannelId } from "@/lib/presets";
import type { ContextItem, ContextKind, EditablePlan, SectionCopy } from "@/lib/schemas";

interface Message {
  /** note: 화면에만 보이는 안내 (API로 보내지 않음) */
  role: "user" | "assistant" | "note";
  content: string;
}

type RightTab = "plan" | "copy" | "preview";

const STORAGE_KEY = "dp-workspace-v1";
const KIND_LABEL: Record<ContextKind, string> = { image: "사진", pdf: "PDF", sheet: "시트", url: "URL" };
const KIND_ICON: Record<ContextKind, string> = { image: "🖼", pdf: "📄", sheet: "📊", url: "🔗" };

function greeting(categoryId: CategoryId, channelId: ChannelId): Message {
  return { role: "assistant", content: demoReply(0, getCategory(categoryId), getChannel(channelId)) };
}

const uid = () => Math.random().toString(36).slice(2, 10);

export default function Workspace({ demoMode, authEnabled }: { demoMode: boolean; authEnabled: boolean }) {
  const [categoryId, setCategoryId] = useState<CategoryId>("beauty");
  const [channelId, setChannelId] = useState<ChannelId>("smartstore");
  const [messages, setMessages] = useState<Message[]>(() => [greeting("beauty", "smartstore")]);
  const [context, setContext] = useState<ContextItem[]>([]);
  const [plan, setPlan] = useState<EditablePlan | null>(null);
  const [input, setInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [writingCopy, setWritingCopy] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("plan");
  /** 모바일에서 채팅을 보고 있는지 (데스크톱은 항상 둘 다 보임) */
  const [mobileChat, setMobileChat] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const category = getCategory(categoryId);
  const channel = getChannel(channelId);
  const started = messages.some((m) => m.role === "user") || context.length > 0;
  const analyzing = context.some((c) => c.status === "analyzing");

  // 자동 저장 / 불러오기 (브라우저에만 저장)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved?.messages?.length) {
        setCategoryId(saved.categoryId);
        setChannelId(saved.channelId);
        setMessages(saved.messages);
        setContext((saved.context ?? []).filter((c: ContextItem) => c.status === "done"));
        setPlan(saved.plan ?? null);
      }
    } catch {
      /* 저장된 작업 없음 */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ categoryId, channelId, messages, context, plan }));
    } catch {
      /* 저장 공간 부족 등은 무시 */
    }
  }, [loaded, categoryId, channelId, messages, context, plan]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function reset(nextCategory = categoryId, nextChannel = channelId) {
    setMessages([greeting(nextCategory, nextChannel)]);
    setContext([]);
    setPlan(null);
  }

  function changeSetting(nextCategory: CategoryId, nextChannel: ChannelId) {
    if (started && !confirm("제품군이나 채널을 바꾸면 지금 작업이 새로 시작됩니다. 계속할까요?")) return;
    setCategoryId(nextCategory);
    setChannelId(nextChannel);
    reset(nextCategory, nextChannel);
  }

  /** API로 보낼 대화: 첫 사용자 메시지부터, 안내(note)는 제외 */
  function apiMessages(list: Message[]) {
    const first = list.findIndex((m) => m.role === "user");
    if (first < 0) return [];
    return list
      .slice(first)
      .filter((m): m is Message & { role: "user" | "assistant" } => m.role !== "note" && Boolean(m.content.trim()));
  }

  async function handleUnauthorized(res: Response) {
    if (res.status === 401) {
      window.location.href = "/login";
      return true;
    }
    return false;
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages(next),
          context: doneContext(),
          category: categoryId,
          channel: channelId,
        }),
      });
      if (await handleUnauthorized(res)) return;
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        setMessages((prev) => [...prev.slice(0, -1), { role: "assistant", content: reply }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "assistant", content: "[오류] 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  // ---------- 첨부 자료 ----------

  async function analyze(item: ContextItem, payload: Record<string, unknown>) {
    setContext((prev) => [...prev, item]);
    try {
      const res = await fetch("/api/attach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: item.kind, name: item.name, ...payload }),
      });
      if (await handleUnauthorized(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setContext((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, status: "done", summary: data.summary, facts: data.facts, dna: data.dna } : c)),
      );
      setMessages((prev) => [
        ...prev,
        {
          role: "note",
          content: `${KIND_ICON[item.kind]} **${item.name}** 분석 완료${data.dna ? " · 제품 DNA 추출" : ""}\n${data.summary}`,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "분석에 실패했습니다.";
      setContext((prev) => prev.map((c) => (c.id === item.id ? { ...c, status: "error", summary: msg } : c)));
      setMessages((prev) => [...prev, { role: "note", content: `⚠️ **${item.name}** 분석 실패: ${msg}` }]);
    }
  }

  async function addFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const kind = kindOf(file);
      if (!kind) {
        setMessages((prev) => [...prev, { role: "note", content: `⚠️ **${file.name}**: 사진, PDF, 엑셀(xlsx), CSV만 올릴 수 있어요.` }]);
        continue;
      }
      if (kind !== "image" && file.size > MAX_DOC_BYTES) {
        setMessages((prev) => [...prev, { role: "note", content: `⚠️ **${file.name}**: 3MB 이하 파일만 올릴 수 있어요.` }]);
        continue;
      }
      const base: ContextItem = { id: uid(), kind, name: file.name, status: "analyzing", summary: "" };
      try {
        if (kind === "image") {
          const img = await prepareImage(file);
          void analyze({ ...base, thumb: img.thumb }, { data: img.data, mediaType: img.mediaType });
        } else {
          void analyze(base, { data: await fileToBase64(file) });
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          { role: "note", content: `⚠️ **${file.name}**: ${err instanceof Error ? err.message : "파일을 읽지 못했어요."}` },
        ]);
      }
    }
  }

  function addUrl() {
    const url = urlInput.trim();
    if (!url) return;
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    let name = normalized;
    try {
      name = new URL(normalized).hostname;
    } catch {
      /* 서버에서 검증 */
    }
    void analyze({ id: uid(), kind: "url", name, status: "analyzing", summary: "" }, { url: normalized });
    setUrlInput("");
    setShowUrl(false);
  }

  // ---------- 기획안 ----------

  async function makePlan() {
    if (planning) return;
    if (plan && !confirm("기획안을 다시 만들면 직접 고친 내용이 바뀝니다. 계속할까요?")) return;
    setPlanning(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages(messages),
          context: doneContext(),
          category: categoryId,
          channel: channelId,
        }),
      });
      if (await handleUnauthorized(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setPlan(data as EditablePlan);
      setRightTab("plan");
      setMobileChat(false);
      setMessages((prev) => [
        ...prev,
        { role: "note", content: "📋 기획안을 만들었어요. **기획안** 탭에서 내용을 고치고 섹션 순서를 바꿀 수 있어요." },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "note", content: `⚠️ 기획안 생성 실패: ${err instanceof Error ? err.message : "다시 시도해 주세요."}` },
      ]);
    } finally {
      setPlanning(false);
    }
  }

  const doneContext = () => context.filter((c) => c.status === "done").map(({ thumb: _thumb, ...c }) => c);

  // ---------- ② 카피 ----------

  async function copyRequest(payload: Record<string, unknown>) {
    const res = await fetch("/api/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, context: doneContext(), category: categoryId, channel: channelId, ...payload }),
    });
    if (await handleUnauthorized(res)) throw new Error("로그인이 필요합니다.");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    return data;
  }

  async function generateAllCopy() {
    if (!plan || writingCopy) return;
    if (plan.sections.some((s) => s.copy) && !confirm("전체 카피를 다시 쓰면 직접 고친 카피가 바뀝니다. 계속할까요?")) return;
    setWritingCopy(true);
    try {
      const { copies } = (await copyRequest({ mode: "all" })) as { copies: Record<string, SectionCopy> };
      // 생성하는 동안 사용자가 고친 기획안을 덮어쓰지 않도록 최신 상태에 카피만 합칩니다
      setPlan((prev) => prev && { ...prev, sections: prev.sections.map((s) => (copies[s.id] ? { ...s, copy: copies[s.id] } : s)) });
      setMessages((prev) => [
        ...prev,
        { role: "note", content: "✍️ 섹션별 카피를 만들었어요. **카피** 탭에서 고치거나, 섹션마다 **대안 3개**를 받아볼 수 있어요." },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "note", content: `⚠️ 카피 생성 실패: ${err instanceof Error ? err.message : "다시 시도해 주세요."}` },
      ]);
    } finally {
      setWritingCopy(false);
    }
  }

  async function requestAlternatives(sectionId: string, instruction: string): Promise<SectionCopy[]> {
    const { alternatives } = (await copyRequest({ mode: "alternatives", sectionId, instruction })) as {
      alternatives: SectionCopy[];
    };
    return alternatives;
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const canPlan = (messages.some((m) => m.role === "user") || context.some((c) => c.status === "done")) && !busy && !analyzing;

  const tabButton = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${active ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"}`;

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-5 py-3">
        <h1 className="mr-2 font-bold">상세페이지 챗봇</h1>
        <ol className="flex items-center gap-1 text-xs font-medium">
          {[
            { label: "① 기획", done: Boolean(plan) },
            { label: "② 카피", done: Boolean(plan?.sections.length && plan.sections.every((x) => x.copy)) },
            { label: "③ 이미지", done: false },
          ].map((step, i, all) => {
            const current = !step.done && all.slice(0, i).every((x) => x.done);
            return (
              <li
                key={step.label}
                className={`rounded-full px-2.5 py-1 ${
                  step.done ? "bg-emerald-50 text-emerald-700" : current ? "bg-brand-soft text-brand" : "bg-gray-100 text-gray-400"
                }`}
              >
                {step.label}
                {step.done && " ✓"}
              </li>
            );
          })}
        </ol>
        {demoMode && (
          <span
            className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800"
            title="ANTHROPIC_API_KEY를 설정하면 실제 Claude 응답으로 바뀝니다."
          >
            데모 모드
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
          <select
            aria-label="제품군"
            value={categoryId}
            onChange={(e) => changeSetting(e.target.value as CategoryId, channelId)}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            aria-label="판매 채널"
            value={channelId}
            onChange={(e) => changeSetting(categoryId, e.target.value as ChannelId)}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5"
          >
            {CHANNELS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => (!started || confirm("새 작업을 시작할까요? 지금 작업은 지워집니다.")) && reset()}
            className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50"
          >
            새 작업
          </button>
          {authEnabled && (
            <button onClick={logout} className="px-2 py-1.5 text-gray-500 hover:text-gray-800">
              로그아웃
            </button>
          )}
        </div>
      </header>

      {/* 모바일 화면 전환 */}
      <nav className="flex gap-1 border-b border-gray-200 bg-gray-100 p-1.5 lg:hidden">
        {(
          [
            ["chat", "채팅"],
            ["plan", "기획안"],
            ["copy", "카피"],
            ["preview", "미리보기"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setMobileChat(id === "chat");
              if (id !== "chat") setRightTab(id);
            }}
            className={`flex-1 ${tabButton(id === "chat" ? mobileChat : !mobileChat && rightTab === id)}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ---------- 채팅 ---------- */}
        <section
          className={`min-h-0 flex-col border-r border-gray-200 ${mobileChat ? "flex" : "hidden"} lg:flex ${
            dragging ? "bg-brand-soft" : ""
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
          }}
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6">
            {messages.map((m, i) =>
              m.role === "note" ? (
                <div key={i} className="mx-auto max-w-[92%] rounded-lg bg-gray-100 px-3.5 py-2.5 text-sm text-gray-600">
                  <Markdown text={m.content} />
                </div>
              ) : (
                <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand px-4 py-2.5 text-white"
                        : "max-w-[90%] rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-sm ring-1 ring-black/5"
                    }
                  >
                    {m.role === "user" ? (
                      m.content
                    ) : m.content ? (
                      <Markdown text={m.content} />
                    ) : (
                      <span className="text-gray-400">입력 중…</span>
                    )}
                  </div>
                </div>
              ),
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-200 bg-white p-4">
            {context.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {context.map((c) => (
                  <span
                    key={c.id}
                    title={c.summary}
                    className={`flex max-w-[220px] items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${
                      c.status === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-gray-200 bg-gray-50"
                    }`}
                  >
                    {c.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.thumb} alt="" className="h-6 w-6 rounded object-cover" />
                    ) : (
                      <span>{KIND_ICON[c.kind]}</span>
                    )}
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-gray-400">
                      {c.status === "analyzing" ? "분석 중…" : c.status === "error" ? "실패" : KIND_LABEL[c.kind]}
                    </span>
                    <button
                      onClick={() => setContext((prev) => prev.filter((x) => x.id !== c.id))}
                      className="shrink-0 text-gray-400 hover:text-gray-700"
                      aria-label={`${c.name} 삭제`}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showUrl && (
              <div className="mb-3 flex gap-2">
                <input
                  autoFocus
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addUrl()}
                  placeholder="참고·경쟁사 상세페이지 주소 (https://…)"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand"
                />
                <button onClick={addUrl} className="rounded-lg bg-gray-900 px-3 text-sm font-medium text-white">
                  추가
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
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
                placeholder="제품에 대해 알려주세요 (Enter 전송, Shift+Enter 줄바꿈)"
                className="flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-brand"
              />
              <button
                onClick={() => void send()}
                disabled={busy || !input.trim()}
                className="rounded-xl bg-brand px-5 py-3 font-semibold text-white disabled:opacity-40"
              >
                전송
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.xlsx,.csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button onClick={() => fileRef.current?.click()} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
                📎 사진·문서 첨부
              </button>
              <button onClick={() => setShowUrl((v) => !v)} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
                🔗 참고 URL
              </button>
              <button
                onClick={() => void makePlan()}
                disabled={!canPlan || planning}
                className="ml-auto rounded-lg bg-gray-900 px-3.5 py-1.5 font-medium text-white disabled:opacity-40"
              >
                {planning ? "기획안 만드는 중…" : plan ? "기획안 다시 만들기" : "📋 기획안 만들기"}
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-400">사진·PDF·엑셀·CSV를 끌어다 놓아도 됩니다. 문서는 3MB까지.</p>
          </div>
        </section>

        {/* ---------- 기획안 / 미리보기 ---------- */}
        <section className={`min-h-0 flex-col ${mobileChat ? "hidden" : "flex"} lg:flex`}>
          <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-5 py-2.5">
            <div className="hidden gap-1 rounded-lg bg-gray-100 p-1 lg:flex">
              <button onClick={() => setRightTab("plan")} className={tabButton(rightTab === "plan")}>
                기획안
              </button>
              <button onClick={() => setRightTab("copy")} className={tabButton(rightTab === "copy")}>
                카피
              </button>
              <button onClick={() => setRightTab("preview")} className={tabButton(rightTab === "preview")}>
                미리보기
              </button>
            </div>
            <p className="text-xs text-gray-500">
              {channel.label} · 폭 {channel.width}px · 섹션 {plan ? plan.sections.length : category.sections.length}개
            </p>
          </div>

          <div className="flex-1 overflow-y-auto bg-gray-100 p-5">
            {rightTab === "preview" ? (
              <Preview category={category} plan={plan} />
            ) : rightTab === "copy" && plan ? (
              <CopyEditor
                plan={plan}
                category={category}
                onChange={setPlan}
                generating={writingCopy}
                onGenerateAll={() => void generateAllCopy()}
                requestAlternatives={requestAlternatives}
              />
            ) : plan ? (
              <PlanEditor plan={plan} onChange={setPlan} />
            ) : (
              <div className="mx-auto mt-10 max-w-sm text-center text-sm text-gray-500">
                <p className="text-base font-semibold text-gray-700">아직 기획안이 없어요</p>
                <p className="mt-2 leading-relaxed">
                  채팅에서 제품 이야기를 나누고 사진·문서·참고 URL을 올린 뒤
                  <br />
                  <b>📋 기획안 만들기</b>를 누르면 정보 요약, 제품 DNA, 섹션 구성안이 여기에 정리됩니다.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
