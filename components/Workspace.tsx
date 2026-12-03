"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import Preview from "./Preview";
import { demoReply } from "@/lib/demo";
import { CATEGORIES, CHANNELS, getCategory, getChannel, type CategoryId, type ChannelId } from "@/lib/presets";

interface Message {
  role: "user" | "assistant";
  content: string;
}

function greeting(categoryId: CategoryId, channelId: ChannelId): Message {
  return { role: "assistant", content: demoReply(0, getCategory(categoryId), getChannel(channelId)) };
}

export default function Workspace({ demoMode, authEnabled }: { demoMode: boolean; authEnabled: boolean }) {
  const [categoryId, setCategoryId] = useState<CategoryId>("beauty");
  const [channelId, setChannelId] = useState<ChannelId>("smartstore");
  const [messages, setMessages] = useState<Message[]>(() => [greeting("beauty", "smartstore")]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const category = getCategory(categoryId);
  const channel = getChannel(channelId);
  const started = messages.some((m) => m.role === "user");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function reset(nextCategory = categoryId, nextChannel = channelId) {
    setMessages([greeting(nextCategory, nextChannel)]);
  }

  function changeSetting(nextCategory: CategoryId, nextChannel: ChannelId) {
    if (started && !confirm("제품군이나 채널을 바꾸면 지금 대화가 새로 시작됩니다. 계속할까요?")) return;
    setCategoryId(nextCategory);
    setChannelId(nextChannel);
    reset(nextCategory, nextChannel);
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const next: Message[] = [...messages, { role: "user", content: text }, { role: "assistant", content: "" }];
    setMessages(next);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 화면에만 보이는 첫 인사는 빼고 보냅니다 (대화는 사용자 메시지로 시작해야 함).
        body: JSON.stringify({ messages: next.slice(1, -1), category: categoryId, channel: channelId }),
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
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

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-5 py-3">
        <h1 className="mr-2 font-bold">상세페이지 챗봇</h1>
        <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">① 입력·기획</span>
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
            onClick={() => (!started || confirm("새 작업을 시작할까요?")) && reset()}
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

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-r border-gray-200">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6">
            {messages.map((m, i) => (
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
            ))}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-200 bg-white p-4">
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={2}
                placeholder="제품에 대해 알려주세요 (Enter 전송, Shift+Enter 줄바꿈)"
                className="flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-brand"
              />
              <button
                onClick={send}
                disabled={busy || !input.trim()}
                className="rounded-xl bg-brand px-5 py-3 font-semibold text-white disabled:opacity-40"
              >
                전송
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-400">사진·URL·문서 첨부는 다음 단계(① 입력·기획)에서 추가됩니다.</p>
          </div>
        </section>

        <section className="hidden min-h-0 lg:block">
          <Preview category={category} channel={channel} />
        </section>
      </div>
    </div>
  );
}
