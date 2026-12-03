"use client";

import { useEffect, useState } from "react";
import PerformancePanel from "./PerformancePanel";
import { getCategory, getChannel } from "@/lib/presets";
import { getTemplate } from "@/lib/templates";

export interface ProjectMeta {
  id: string;
  title: string;
  categoryId: string;
  channelId: string;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  steps: { plan: boolean; copy: boolean; image: boolean; review?: boolean };
  sectionCount: number;
  costUsd?: number;
}

interface Props {
  currentId: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  /** 지금 열려 있는 작업을 지웠을 때 (저장하지 않고 새로 시작) */
  onDeletedCurrent: () => void;
  /** 구글 시트 주소 (연결된 경우) */
  sheetUrl?: string | null;
}

function when(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "방금";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return new Date(iso).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
}

export default function ProjectList({ currentId, onClose, onOpen, onNew, onDeletedCurrent, sheetUrl }: Props) {
  const [perfId, setPerfId] = useState("");
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [query, setQuery] = useState("");

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProjects(data.projects);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "작업 목록을 불러오지 못했어요.");
      setProjects([]);
    }
  }

  useEffect(() => {
    void load();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function duplicate(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/projects/${id}/duplicate`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await load();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "복제하지 못했어요.");
    } finally {
      setBusyId("");
    }
  }

  async function remove(p: ProjectMeta) {
    if (!confirm(`"${p.title}" 작업을 삭제할까요? 되돌릴 수 없어요.`)) return;
    setBusyId(p.id);
    try {
      const res = await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      if (p.id === currentId) onDeletedCurrent();
      await load();
    } catch {
      setError("삭제하지 못했어요.");
    } finally {
      setBusyId("");
    }
  }

  const shown = (projects ?? []).filter((p) => !query.trim() || p.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="작업 목록"
        className="flex h-full w-full max-w-md flex-col bg-gray-50 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-5 py-3">
          <h2 className="font-bold">작업 목록</h2>
          {sheetUrl && (
            <a href={sheetUrl} target="_blank" rel="noreferrer" className="text-xs text-emerald-700 underline">
              구글 시트 열기 ↗
            </a>
          )}
          <button
            onClick={() => {
              onNew();
              onClose();
            }}
            className="ml-auto rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white"
          >
            + 새 작업
          </button>
          <button onClick={onClose} className="px-2 py-1 text-gray-500 hover:text-gray-800" aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="border-b border-gray-200 bg-white px-5 py-2.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="제품명으로 찾기"
            className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-brand"
          />
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {projects === null ? (
            <p className="text-sm text-gray-500">불러오는 중…</p>
          ) : shown.length === 0 ? (
            <p className="mt-6 text-center text-sm text-gray-500">{query ? "찾는 작업이 없어요." : "아직 저장된 작업이 없어요."}</p>
          ) : (
            shown.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl bg-white p-3.5 shadow-sm ring-1 ${p.id === currentId ? "ring-2 ring-brand" : "ring-black/5"}`}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.title}</p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {getCategory(p.categoryId).label} · {getChannel(p.channelId).label} · {getTemplate(p.templateId).label} ·{" "}
                      {when(p.updatedAt)}
                      {p.costUsd ? ` · 약 $${p.costUsd.toFixed(2)}` : ""}
                    </p>
                  </div>
                  {p.id === currentId && <span className="shrink-0 text-xs font-medium text-brand">지금 작업</span>}
                </div>
                <div className="mt-2 flex items-center gap-1 text-[11px]">
                  {(
                    [
                      ["기획", p.steps.plan],
                      ["카피", p.steps.copy],
                      ["이미지", p.steps.image],
                      ["검수", Boolean(p.steps.review)],
                    ] as const
                  ).map(([label, done]) => (
                    <span key={label} className={`rounded-full px-2 py-0.5 ${done ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-400"}`}>
                      {label}
                      {done && " ✓"}
                    </span>
                  ))}
                  <div className="ml-auto flex gap-1">
                    {p.id !== currentId && (
                      <button
                        onClick={() => onOpen(p.id)}
                        disabled={Boolean(busyId)}
                        className="rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                      >
                        이어서 하기
                      </button>
                    )}
                    <button
                      onClick={() => setPerfId((v) => (v === p.id ? "" : p.id))}
                      aria-expanded={perfId === p.id}
                      className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50"
                    >
                      성과
                    </button>
                    <button
                      onClick={() => void duplicate(p.id)}
                      disabled={Boolean(busyId)}
                      className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-50 disabled:opacity-40"
                    >
                      {busyId === p.id ? "…" : "복제"}
                    </button>
                    <button
                      onClick={() => void remove(p)}
                      disabled={Boolean(busyId)}
                      className="rounded-md px-2 py-1 text-xs text-gray-400 hover:text-red-600 disabled:opacity-40"
                      aria-label={`${p.title} 삭제`}
                    >
                      삭제
                    </button>
                  </div>
                </div>
                {perfId === p.id && <PerformancePanel projectId={p.id} sheetsOn={Boolean(sheetUrl)} />}
              </div>
            ))
          )}
        </div>
        <p className="border-t border-gray-200 bg-white px-5 py-2.5 text-xs leading-relaxed text-gray-400">
          작업은 자동으로 서버에 저장되어 다른 기기·팀원과 같이 볼 수 있어요. 같은 작업을 두 곳에서 동시에 고치면 마지막에 저장한 쪽이 남아요.
        </p>
      </aside>
    </div>
  );
}
