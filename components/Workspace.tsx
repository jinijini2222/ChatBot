"use client";

import { useEffect, useRef, useState } from "react";
import CopyEditor from "./CopyEditor";
import GuideManager from "./GuideManager";
import TeamAvatar from "./TeamAvatar";
import TeamRoom, { TeamRoomDock, useTeamDock } from "./TeamRoom";
import type { TeamActivity } from "@/lib/teamLines";
import ImageEditor, { needsImage } from "./ImageEditor";
import Markdown from "./Markdown";
import PlanEditor from "./PlanEditor";
import Preview from "./Preview";
import ProjectList from "./ProjectList";
import ReferencePicker from "./ReferencePicker";
import ReviewPanel from "./ReviewPanel";
import PromoStart from "./PromoStart";
import { addMonthlySpend, getMonthlySpend } from "@/lib/budget";
import { demoReply } from "@/lib/demo";
import { clearImages, deleteImage, getImage, saveImage } from "@/lib/imagedb";
import type { ImageQuality, ImageSettings } from "@/lib/images";
import { MAX_DOC_BYTES, fileToBase64, kindOf, prepareImage, shrinkDataUrl } from "@/lib/files";
import { dismissedNotes, openIssues, reviewDone, toReview } from "@/lib/review";
import { CATEGORIES, CHANNELS, getCategory, getChannel, type CategoryId, type ChannelId } from "@/lib/presets";
import { newProjectId, uploadImages } from "@/lib/sync";
import { RECOMMENDED, type TemplateId } from "@/lib/templates";
import { effectiveGuide, withGuideWords, type GuideSummary } from "@/lib/guides";
import { TEAM, noteMember } from "@/lib/team";
import { WORK_KINDS, categoryFor, preparedPlan, promoGreeting, skipCopy, workKind, type WorkKind } from "@/lib/promo";
import type { ContextItem, ContextKind, EditablePlan, ReviewOutput, SectionCopy, SectionImage } from "@/lib/schemas";

interface Message {
  /** note: 화면에만 보이는 안내 (API로 보내지 않음) */
  role: "user" | "assistant" | "note";
  content: string;
}

type RightTab = "plan" | "copy" | "image" | "review" | "preview";

/** 상세페이지와 기획전은 이 브라우저에 따로 저장 */
const STORAGE_KEYS: Record<WorkKind, string> = { detail: "dp-workspace-v1", promo: "dp-workspace-promo-v1" };
const KIND_LABEL: Record<ContextKind, string> = { image: "사진", pdf: "PDF", sheet: "시트", url: "URL" };
const KIND_ICON: Record<ContextKind, string> = { image: "🖼", pdf: "📄", sheet: "📊", url: "🔗" };

function greeting(kind: WorkKind, categoryId: CategoryId, channelId: ChannelId): Message {
  const category = getCategory(categoryId);
  const channel = getChannel(channelId);
  return { role: "assistant", content: kind === "promo" ? promoGreeting(category, channel) : demoReply(0, category, channel) };
}

interface Cost {
  claude: number;
  images: number;
}
const ZERO_COST: Cost = { claude: 0, images: 0 };
const COST_SENTINEL = "\u0000COST:";

const uid = () => Math.random().toString(36).slice(2, 10);

export default function Workspace({
  kind = "detail",
  demoMode,
  authEnabled,
  imageSettings,
  storage,
  sheetUrl = null,
}: {
  /** detail: 상세페이지 · promo: 기획전 (챗봇·작업·작업 목록이 따로) */
  kind?: WorkKind;
  demoMode: boolean;
  authEnabled: boolean;
  imageSettings: ImageSettings;
  /** 서버 저장소: blob(Vercel) · file(로컬 개발) · none(브라우저에만 저장) */
  storage: "blob" | "file" | "none";
  /** 구글 시트 주소 (연결된 경우) */
  sheetUrl?: string | null;
}) {
  const [projectId, setProjectId] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [showProjects, setShowProjects] = useState(false);
  const [switching, setSwitching] = useState(false);
  /** 이번 작업에 쓴 예상 비용 (USD) */
  const [cost, setCost] = useState<Cost>(ZERO_COST);
  const addCost = (kind: keyof Cost, usd: number) => usd > 0 && setCost((c) => ({ ...c, [kind]: c[kind] + usd }));
  const addHeaderCost = (res: Response) => addCost("claude", Number(res.headers.get("X-Cost-Usd")) || 0);
  const [categoryId, setCategoryId] = useState<CategoryId>("beauty");
  const [channelId, setChannelId] = useState<ChannelId>("smartstore");
  const [messages, setMessages] = useState<Message[]>(() => [greeting(kind, "beauty", "smartstore")]);
  const [context, setContext] = useState<ContextItem[]>([]);
  const [plan, setPlan] = useState<EditablePlan | null>(null);
  const [input, setInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [writingCopy, setWritingCopy] = useState(false);
  const [planningImages, setPlanningImages] = useState(false);
  /** 프롬프트를 다시 만드는 중인 섹션 */
  const [regenerating, setRegenerating] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  /** 기획에 참고할 잘 팔린 페이지 (작업 ID) */
  const [referenceIds, setReferenceIds] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState<TemplateId>(RECOMMENDED.beauty);
  /** 디자인 가이드 (브랜드 또는 제품 시리즈) */
  const [guideId, setGuideId] = useState("");
  /** 상세페이지 폭 (채널 기본과 다를 때만) */
  const [pageWidth, setPageWidth] = useState<number | undefined>();
  const [guides, setGuides] = useState<GuideSummary[]>([]);
  const [showGuides, setShowGuides] = useState(false);
  const [spentUsd, setSpentUsd] = useState(0);
  const [rightTab, setRightTab] = useState<RightTab>("plan");
  /** 모바일에서 채팅을 보고 있는지 (데스크톱은 항상 둘 다 보임) */
  const [mobileChat, setMobileChat] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const guide = effectiveGuide(guides, guideId);
  /** 가이드 금지어까지 더한 제품군 (카피 위험 표현 검사용) */
  const category = withGuideWords(categoryFor(kind, getCategory(categoryId)), guide?.content);
  const STORAGE_KEY = STORAGE_KEYS[kind];
  const promo = kind === "promo";
  const baseChannel = getChannel(channelId);
  /** 채널이 여러 폭을 허용하면 고른 폭으로 (예: 기타 오픈마켓 860 · 1280 · 900 · 720) */
  const channel = pageWidth && baseChannel.widths?.includes(pageWidth) ? { ...baseChannel, width: pageWidth } : baseChannel;
  const started = messages.some((m) => m.role === "user") || context.length > 0;
  const analyzing = context.some((c) => c.status === "analyzing");
  /** 이미지 생성에 참조할 제품 사진: 첨부한 사진 중 첫 번째 */
  const reference = context.find((c) => c.kind === "image" && c.status === "done" && c.refImageId);
  const imageTargets = plan?.sections.filter(needsImage) ?? [];
  const imagesDone = imageTargets.length > 0 && imageTargets.every((s) => s.image?.imageId);
  /** 회의실 말풍선: 지금 팀이 하는 일 */
  const activity: TeamActivity | null = planning
    ? "plan"
    : writingCopy
      ? "copy"
      : planningImages || regenerating.length > 0 || plan?.sections.some((s) => s.image?.status === "generating")
        ? "image"
        : reviewing
          ? "review"
          : analyzing
            ? "attach"
            : busy
              ? "chat"
              : null;
  /** 새 작업 화면엔 큰 회의실이 있으니 작은 회의실은 숨김 */
  const bigRoomVisible = !plan && rightTab === "plan";
  const dock = useTeamDock();
  const dockOpen = !bigRoomVisible && !dock.collapsed;

  /** 저장된 작업(브라우저 또는 서버)을 화면에 펼칩니다 */
  function applyState(saved: {
    id?: string;
    kind?: WorkKind;
    categoryId: CategoryId;
    channelId: ChannelId;
    templateId?: TemplateId;
    guideId?: string;
    pageWidth?: number;
    messages: Message[];
    context?: ContextItem[];
    plan?: EditablePlan | null;
    cost?: Cost;
  }) {
    setProjectId(saved.id || newProjectId());
    setCost(saved.cost ?? ZERO_COST);
    setCategoryId(saved.categoryId);
    setChannelId(saved.channelId);
    setTemplateId(saved.templateId ?? RECOMMENDED[saved.categoryId] ?? "minimal");
    setGuideId(saved.guideId ?? "");
    setPageWidth(saved.pageWidth);
    setMessages(saved.messages);
    setContext((saved.context ?? []).filter((c) => c.status === "done"));
    // 저장 전에 생성 중이던 이미지는 다시 시도할 수 있게 되돌립니다
    const savedPlan = saved.plan ?? null;
    setPlan(
      savedPlan && {
        ...savedPlan,
        sections: savedPlan.sections.map((s) =>
          s.image?.status === "generating" ? { ...s, image: { ...s.image, status: "idle" } } : s,
        ),
      },
    );
  }

  // 불러오기: 이 브라우저에 마지막으로 열어둔 작업
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved?.messages?.length) applyState({ ...saved, id: saved.projectId });
      else setProjectId(newProjectId());
    } catch {
      setProjectId(newProjectId());
    }
    setSpentUsd(getMonthlySpend());
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 브라우저 자동 저장 (항상)
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ projectId, categoryId, channelId, templateId, guideId, pageWidth, messages, context, plan, cost }));
    } catch {
      /* 저장 공간 부족 등은 무시 */
    }
  }, [loaded, projectId, categoryId, channelId, templateId, guideId, pageWidth, messages, context, plan, cost]);

  // 서버 자동 저장: 마지막 변경 2초 뒤
  const snapshotRef = useRef<() => Record<string, unknown> | null>(() => null);
  snapshotRef.current = () =>
    started && projectId
      ? {
          id: projectId,
          ...(promo ? { kind: "promo" } : {}),
          categoryId,
          channelId,
          templateId,
          guideId: guideId || undefined,
          pageWidth,
          messages: messages.filter((m) => m.content.trim()),
          context: context.filter((c) => c.status === "done"),
          plan,
          cost,
        }
      : null;

  async function saveNow(): Promise<boolean> {
    const snapshot = snapshotRef.current();
    if (storage === "none" || !snapshot) return true;
    setSaveState("saving");
    try {
      const snapPlan = snapshot.plan as EditablePlan | null;
      const ids = [
        ...(snapPlan?.sections.map((s) => s.image?.imageId) ?? []),
        ...(snapshot.context as ContextItem[]).map((c) => c.refImageId),
      ].filter((id): id is string => Boolean(id));
      await uploadImages(ids);
      const res = await fetch(`/api/projects/${snapshot.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
      });
      if (await handleUnauthorized(res)) return false;
      if (!res.ok) throw new Error();
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("error");
      return false;
    }
  }

  useEffect(() => {
    if (!loaded || storage === "none" || !started || busy) return;
    const timer = setTimeout(() => void saveNow(), 2000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, projectId, categoryId, channelId, templateId, guideId, pageWidth, messages, context, plan, cost, busy]);

  // 디자인 가이드 목록 (서버 저장소가 있을 때)
  async function loadGuides() {
    if (storage === "none") return;
    try {
      const res = await fetch("/api/guides");
      if (!res.ok) return;
      const data = await res.json();
      setGuides(data.guides ?? []);
    } catch {
      /* 가이드 없이 계속 */
    }
  }
  useEffect(() => {
    void loadGuides();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 구글 시트의 "열기" 링크(/?project=작업ID)로 들어오면 그 작업을 엽니다
  useEffect(() => {
    if (!loaded || storage === "none") return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("project");
    if (!id) return;
    url.searchParams.delete("project");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (id !== projectId) void openProject(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  async function openProject(id: string) {
    if (switching) return;
    setSwitching(true);
    try {
      if (!(await saveNow()) && !confirm("지금 작업을 서버에 저장하지 못했어요. 그래도 다른 작업을 열까요?")) return;
      const res = await fetch(`/api/projects/${id}`);
      if (await handleUnauthorized(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      // 다른 종류(상세페이지 ↔ 기획전) 작업이면 그쪽 화면에서 엽니다
      const dataKind: WorkKind = data.kind === "promo" ? "promo" : "detail";
      if (dataKind !== kind) {
        window.location.href = `${workKind(dataKind).path}?project=${encodeURIComponent(id)}`;
        return;
      }
      applyState(data);
      setSaveState("saved");
      setShowProjects(false);
      setRightTab(data.plan ? "preview" : "plan");
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : "작업을 열지 못했어요.");
    } finally {
      setSwitching(false);
    }
  }

  async function startNew() {
    if (storage === "none") {
      if (started && !confirm("새 작업을 시작할까요? 지금 작업은 지워집니다.")) return;
    } else if (started && !(await saveNow()) && !confirm("지금 작업을 서버에 저장하지 못했어요. 그래도 새 작업을 시작할까요?")) {
      return;
    }
    reset();
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function reset(nextCategory = categoryId, nextChannel = channelId) {
    setMessages([greeting(kind, nextCategory, nextChannel)]);
    setContext([]);
    setPlan(null);
    setCost(ZERO_COST);
    setProjectId(newProjectId());
    setSaveState("idle");
    // 서버 저장이 없으면 이전 작업 이미지는 더 쓸 일이 없어 비웁니다
    if (storage === "none") void clearImages().catch(() => undefined);
  }

  function changeSetting(nextCategory: CategoryId, nextChannel: ChannelId) {
    if (
      started &&
      !confirm(
        storage === "none"
          ? "제품군이나 채널을 바꾸면 지금 작업이 새로 시작됩니다. 계속할까요?"
          : "제품군이나 채널을 바꾸면 새 작업이 시작됩니다. 지금 작업은 작업 목록에 남아요. 계속할까요?",
      )
    )
      return;
    if (storage !== "none" && started) void saveNow();
    setCategoryId(nextCategory);
    setChannelId(nextChannel);
    setTemplateId(RECOMMENDED[nextCategory]);
    setPageWidth(undefined);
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
    // 답이 흐르는 동안 안내(note)가 뒤에 붙어도 지워지지 않게, 답 자리를 번호로 고칩니다
    const replyAt = next.length;
    const setReply = (content: string) =>
      setMessages((prev) => prev.map((m, i) => (i === replyAt ? { role: "assistant", content } : m)));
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
          kind,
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
        // 응답 끝의 비용 표시는 화면에 보이지 않게 떼어냅니다
        const mark = reply.indexOf(COST_SENTINEL);
        const visible = mark >= 0 ? reply.slice(0, mark) : reply;
        setReply(visible);
      }
      const mark = reply.indexOf(COST_SENTINEL);
      if (mark >= 0) addCost("claude", Number(reply.slice(mark + COST_SENTINEL.length)) || 0);
    } catch {
      setReply("[오류] 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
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
      addHeaderCost(res);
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
          const refImageId = await saveImage(img.dataUrl).catch(() => undefined);
          void analyze({ ...base, thumb: img.thumb, refImageId }, { data: img.data, mediaType: img.mediaType });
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
          guideId: guideId || undefined,
          kind,
          referenceIds: promo ? undefined : plan ? plan.basedOn?.map((r) => r.id) : referenceIds,
        }),
      });
      if (await handleUnauthorized(res)) return;
      addHeaderCost(res);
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

  // ---------- 기획전: 준비된 기획·카피로 건너뛰기 ----------

  function startPrepared(text: string, withCopy: boolean) {
    if (plan && !confirm("지금 기획안을 붙여 넣은 내용으로 바꿀까요?")) return;
    const next = preparedPlan(text, { skipCopy: withCopy, channel });
    setPlan(next);
    setRightTab(withCopy ? "image" : "copy");
    setMobileChat(false);
    setMessages((prev) => [
      ...prev,
      {
        role: "note",
        content: withCopy
          ? `⏭️ 기획안을 준비된 기획·카피로 만들었어요 (섹션 ${next.sections.length}개). **1 기획 · 2 카피**는 건너뛰고 **이미지** 단계로 가요. 문구는 카피 탭에서 고칠 수 있어요.`
          : `⏭️ 기획안을 준비된 기획으로 만들었어요 (섹션 ${next.sections.length}개). **카피** 탭에서 **전체 카피 만들기**를 누르세요.`,
      },
    ]);
  }

  function skipCopyStep() {
    if (!plan) return;
    setPlan(skipCopy(plan));
    setMessages((prev) => [
      ...prev,
      { role: "note", content: "⏭️ 카피 단계를 건너뛰었어요. 정해진 문구를 **카피** 탭 칸에 직접 넣어 주세요." },
    ]);
  }

  const doneContext = () =>
    context.filter((c) => c.status === "done").map(({ thumb: _thumb, refImageId: _ref, ...c }) => c);

  // ---------- ② 카피 ----------

  async function copyRequest(payload: Record<string, unknown>) {
    const res = await fetch("/api/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, context: doneContext(), category: categoryId, channel: channelId, guideId: guideId || undefined, kind, ...payload }),
    });
    if (await handleUnauthorized(res)) throw new Error("로그인이 필요합니다.");
    addHeaderCost(res);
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

  // ---------- ⑤ 검수 ----------

  async function runReview() {
    if (!plan || reviewing) return;
    setReviewing(true);
    try {
      // 섹션 이미지를 축소본으로 함께 보내 카피와 맞는지 보게 합니다
      const images: Record<string, string> = {};
      await Promise.all(
        plan.sections.map(async (s) => {
          if (!s.image?.imageId) return;
          const url = await getImage(s.image.imageId).catch(() => undefined);
          if (!url) return;
          const b64 = await shrinkDataUrl(url).catch(() => "");
          if (b64) images[s.id] = b64;
        }),
      );
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          context: doneContext(),
          category: categoryId,
          channel: channelId,
          guideId: guideId || undefined,
          kind,
          images,
          dismissed: dismissedNotes(plan),
        }),
      });
      if (await handleUnauthorized(res)) return;
      addHeaderCost(res);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const out = data.review as ReviewOutput;
      // 검수하는 동안 고친 내용은 그대로 두고 결과만 붙입니다 (기준은 보낸 시점의 상태)
      const review = toReview(plan, out);
      setPlan((prev) => prev && { ...prev, review });
      const high = review.issues.filter((i) => i.severity === "high").length;
      setMessages((prev) => [
        ...prev,
        {
          role: "note",
          content: review.issues.length
            ? `🔍 검수했어요: 고칠 곳 ${review.issues.length}개${high ? ` (꼭 고치기 ${high}개)` : ""}. **검수** 탭에서 수정안을 확인하고 적용하세요.`
            : "🔍 검수했어요. 고칠 곳을 찾지 못했어요.",
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "note", content: `⚠️ 검수 실패: ${err instanceof Error ? err.message : "다시 시도해 주세요."}` },
      ]);
    } finally {
      setReviewing(false);
    }
  }

  // ---------- ③ 이미지 ----------

  /** 최신 상태의 섹션 이미지 정보만 고칩니다 (동시에 여러 장 생성해도 서로 덮어쓰지 않도록) */
  function patchImage(sectionId: string, patch: Partial<SectionImage>) {
    setPlan(
      (prev) =>
        prev && {
          ...prev,
          sections: prev.sections.map((s) => (s.id === sectionId && s.image ? { ...s, image: { ...s.image, ...patch } } : s)),
        },
    );
  }

  async function planImages() {
    if (!plan || planningImages) return;
    if (plan.sections.some((s) => s.image) && !confirm("이미지 기획을 다시 하면 프롬프트가 바뀝니다. 만든 이미지는 섹션에 그대로 남아요. 계속할까요?"))
      return;
    setPlanningImages(true);
    try {
      const res = await fetch("/api/images/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, category: categoryId, channel: channelId, guideId: guideId || undefined, kind, hasReference: Boolean(reference) }),
      });
      if (await handleUnauthorized(res)) return;
      addHeaderCost(res);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const images = data.images as Record<string, SectionImage>;
      setPlan(
        (prev) =>
          prev && {
            ...prev,
            sections: prev.sections.map((s) =>
              images[s.id]
                ? {
                    ...s,
                    image: {
                      ...images[s.id],
                      imageId: s.image?.imageId,
                      source: s.image?.source,
                      status: "idle",
                    },
                  }
                : s,
            ),
          },
      );
      setMessages((prev) => [
        ...prev,
        {
          role: "note",
          content: "🎨 섹션별 이미지를 기획했어요. **이미지** 탭에서 GPT Image로 바로 만들거나, 드롭샷 프롬프트를 복사해 쓸 수 있어요.",
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "note", content: `⚠️ 이미지 기획 실패: ${err instanceof Error ? err.message : "다시 시도해 주세요."}` },
      ]);
    } finally {
      setPlanningImages(false);
    }
  }

  /** 한 섹션의 이미지 프롬프트만 다시 설계 (만든 이미지는 그대로) */
  async function regeneratePrompt(sectionId: string, instruction: string) {
    const section = plan?.sections.find((s) => s.id === sectionId);
    if (!plan || !section || regenerating.includes(sectionId)) return;
    setRegenerating((prev) => [...prev, sectionId]);
    try {
      const res = await fetch("/api/images/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          category: categoryId,
          channel: channelId,
          guideId: guideId || undefined,
          kind,
          hasReference: Boolean(reference),
          sectionId,
          instruction,
        }),
      });
      if (await handleUnauthorized(res)) return;
      addHeaderCost(res);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const next = (data.images as Record<string, SectionImage>)[sectionId];
      if (!next) throw new Error("프롬프트를 받지 못했어요.");
      setPlan(
        (prev) =>
          prev && {
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === sectionId
                ? { ...s, image: { ...next, imageId: s.image?.imageId, source: s.image?.source, status: s.image?.status === "generating" ? "generating" : "idle", error: undefined } }
                : s,
            ),
          },
      );
    } catch (err) {
      patchImage(sectionId, { error: `프롬프트 다시 만들기 실패: ${err instanceof Error ? err.message : "다시 시도해 주세요."}` });
    } finally {
      setRegenerating((prev) => prev.filter((id) => id !== sectionId));
    }
  }

  async function generateImage(sectionId: string, quality: ImageQuality) {
    const section = plan?.sections.find((s) => s.id === sectionId);
    const image = section?.image;
    if (!plan || !section || !image || image.status === "generating") return;
    if (!image.gptPrompt.trim()) {
      patchImage(sectionId, { error: "GPT Image 프롬프트가 비어 있어요. 프롬프트 보기에서 채워 주세요." });
      return;
    }
    if (!imageSettings.demo && getMonthlySpend() + imageSettings.prices[quality] > imageSettings.monthlyBudgetUsd) {
      patchImage(sectionId, { error: "이번 달 이미지 예산 상한에 도달했어요." });
      return;
    }
    patchImage(sectionId, { status: "generating", error: undefined });
    try {
      let ref: string | undefined;
      if (image.useReference && reference?.refImageId) {
        ref = (await getImage(reference.refImageId))?.split(",")[1];
      }
      const res = await fetch("/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: image.gptPrompt,
          aspect: image.aspect,
          quality,
          dna: plan.productDNA,
          reference: ref,
          label: section.name,
        }),
      });
      if (await handleUnauthorized(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const imageId = await saveImage(data.image);
      if (image.imageId) void deleteImage(image.imageId).catch(() => undefined);
      if (data.estimatedUsd) {
        setSpentUsd(addMonthlySpend(data.estimatedUsd));
        addCost("images", data.estimatedUsd);
      }
      patchImage(sectionId, { imageId, source: data.demo ? "demo" : "gpt", status: "idle" });
    } catch (err) {
      patchImage(sectionId, { status: "error", error: err instanceof Error ? err.message : "이미지를 만들지 못했어요." });
    }
  }

  async function generateAllImages(quality: ImageQuality) {
    if (!plan) return;
    const todo = plan.sections.filter((s) => needsImage(s) && !s.image?.imageId && s.image?.status !== "generating");
    if (!todo.length) return;
    const cost = imageSettings.prices[quality] * todo.length;
    if (!imageSettings.demo) {
      if (getMonthlySpend() + cost > imageSettings.monthlyBudgetUsd) {
        alert(`예상 비용 $${cost.toFixed(2)}가 이번 달 남은 예산을 넘어요. 품질을 낮추거나 섹션별로 만들어 주세요.`);
        return;
      }
      if (!confirm(`${todo.length}장을 만듭니다. 예상 비용은 약 $${cost.toFixed(2)}예요. 계속할까요?`)) return;
    }
    // 2장씩 동시에 만듭니다
    const queue = [...todo];
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) await generateImage(s.id, quality);
    };
    await Promise.all([worker(), worker()]);
  }

  async function uploadImage(sectionId: string, file: File, source: "dropshot" | "upload") {
    if (!file.type.startsWith("image/")) return;
    try {
      const { dataUrl } = await prepareImage(file);
      const imageId = await saveImage(dataUrl);
      const old = plan?.sections.find((s) => s.id === sectionId)?.image?.imageId;
      if (old) void deleteImage(old).catch(() => undefined);
      patchImage(sectionId, { imageId, source, status: "idle", error: undefined });
    } catch (err) {
      patchImage(sectionId, { error: err instanceof Error ? err.message : "이미지를 올리지 못했어요." });
    }
  }

  function removeImage(sectionId: string) {
    const old = plan?.sections.find((s) => s.id === sectionId)?.image?.imageId;
    if (old) void deleteImage(old).catch(() => undefined);
    patchImage(sectionId, { imageId: undefined, source: undefined, status: "idle", error: undefined });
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
      {showGuides && (
        <GuideManager
          category={category}
          templateId={templateId}
          onClose={() => setShowGuides(false)}
          onChanged={() => void loadGuides()}
        />
      )}
      {showProjects && (
        <ProjectList
          kind={kind}
          currentId={projectId}
          onClose={() => setShowProjects(false)}
          onOpen={(id) => void openProject(id)}
          onNew={() => void startNew()}
          onDeletedCurrent={reset}
          sheetUrl={sheetUrl}
        />
      )}
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-5 py-3">
        <h1 className="sr-only">{workKind(kind).title}</h1>
        {/* 상세페이지 · 기획전: 챗봇과 작업이 따로 */}
        <nav aria-label="작업 종류" className="mr-1 flex gap-1 rounded-lg bg-gray-100 p-1">
          {WORK_KINDS.map((k) => (
            <a
              key={k.id}
              href={k.path}
              aria-current={k.id === kind ? "page" : undefined}
              onClick={async (e) => {
                e.preventDefault();
                if (k.id === kind) return;
                if (started) await saveNow();
                window.location.href = k.path;
              }}
              className={`rounded-md px-3 py-1 text-sm font-bold ${
                k.id === kind ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {k.label}
            </a>
          ))}
        </nav>
        <ol className="flex items-center gap-1 text-xs font-medium">
          {[
            { label: "1 기획", done: Boolean(plan), skipped: plan?.skipped?.plan },
            { label: "2 카피", done: Boolean(plan?.sections.length && plan.sections.every((x) => x.copy)), skipped: plan?.skipped?.copy },
            { label: "3 이미지", done: imagesDone },
            { label: "4 검수", done: reviewDone(plan) },
          ].map((step, i, all) => {
            const current = !step.done && all.slice(0, i).every((x) => x.done);
            return (
              <li
                key={step.label}
                className={`rounded-full px-2.5 py-1 ${
                  step.done ? "bg-emerald-50 text-emerald-700" : current ? "bg-brand-soft text-brand" : "bg-gray-100 text-gray-400"
                }`}
              >
                <span className="mr-1 font-bold">{step.label.split(" ")[0]}</span>
                {step.label.split(" ")[1]}
                {"skipped" in step && step.skipped ? " 건너뜀" : step.done && " ✓"}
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
          {storage !== "none" && (
            <>
              <select
                aria-label="디자인 가이드"
                value={guide ? guideId : ""}
                onChange={(e) => setGuideId(e.target.value)}
                className="max-w-[11rem] rounded-lg border border-gray-300 bg-white px-2.5 py-1.5"
                title="고른 브랜드·시리즈 가이드가 기획·카피·이미지·검수와 상세페이지 디자인에 자동으로 들어가요"
              >
                <option value="">가이드 없음</option>
                {guides
                  .filter((g) => g.kind === "brand")
                  .flatMap((b) => [b, ...guides.filter((s) => s.brandId === b.id)])
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.kind === "series" ? `　${effectiveGuide(guides, g.id)?.label}` : g.name}
                    </option>
                  ))}
              </select>
              <button onClick={() => setShowGuides(true)} aria-label="디자인 가이드 열기" className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
                <span className="flex items-center gap-1">
                  <TeamAvatar id="guide" size={18} />
                  디자인 가이드
                </span>
              </button>
            </>
          )}
          {cost.claude + cost.images > 0 && (
            <span
              className="text-xs text-gray-500"
              title={`Claude 약 $${cost.claude.toFixed(3)} · 이미지 약 $${cost.images.toFixed(2)} (예상 금액 · 실제 청구액은 각 콘솔에서 확인)`}
            >
              이번 작업 약 ${(cost.claude + cost.images).toFixed(2)}
            </span>
          )}
          {storage !== "none" && (
            <span className="text-xs text-gray-400" aria-live="polite">
              {saveState === "saving"
                ? "저장 중…"
                : saveState === "saved"
                  ? "서버에 저장됨"
                  : saveState === "error"
                    ? <button onClick={() => void saveNow()} className="text-red-600 underline">저장 실패 · 다시 시도</button>
                    : ""}
            </span>
          )}
          {storage !== "none" && (
            <button onClick={() => setShowProjects(true)} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
              작업 목록
            </button>
          )}
          <button onClick={() => void startNew()} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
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
            ["image", "이미지"],
            ["review", "검수"],
            ["preview", "미리보기"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setMobileChat(id === "chat");
              if (id !== "chat") setRightTab(id);
            }}
            className={`flex-1 !px-1 max-sm:!text-[13px] ${tabButton(id === "chat" ? mobileChat : !mobileChat && rightTab === id)}`}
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
                <div key={i} className="mx-auto flex max-w-[92%] items-start gap-2 rounded-lg bg-gray-100 px-3 py-2.5 text-sm text-gray-600" data-note-by={noteMember(m.content)}>
                  <TeamAvatar id={noteMember(m.content)} size={24} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="mb-0.5 text-[11px] font-semibold text-gray-500">
                      {TEAM[noteMember(m.content)].name} · {TEAM[noteMember(m.content)].role}
                    </p>
                    <Markdown text={m.content} />
                  </div>
                </div>
              ) : (
                <div key={i} className={m.role === "user" ? "flex justify-end" : "flex items-start gap-2"}>
                  {m.role === "assistant" && <TeamAvatar id="planner" size={32} className="mt-0.5" />}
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
            {/* 작은 회의실이 열려 있으면 마지막 메시지가 가려지지 않게 아래 여백 */}
            <div ref={bottomRef} className={dockOpen ? "lg:h-[220px]" : "lg:h-8"} aria-hidden />
          </div>

          {/* 작은 회의실: 채팅 영역 오른쪽 아래 (클릭은 통과) */}
          <div className="relative h-0">
            {!bigRoomVisible && <TeamRoomDock activity={activity} collapsed={dock.collapsed} onToggle={dock.toggle} />}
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
                placeholder={promo ? "기획전에 대해 알려주세요 (Enter 전송, Shift+Enter 줄바꿈)" : "제품에 대해 알려주세요 (Enter 전송, Shift+Enter 줄바꿈)"}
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
              <button onClick={() => setRightTab("plan")} className={`${tabButton(rightTab === "plan")} flex items-center gap-1`}>
                <TeamAvatar id="planner" size={18} />
                기획안
              </button>
              <button onClick={() => setRightTab("copy")} className={`${tabButton(rightTab === "copy")} flex items-center gap-1`}>
                <TeamAvatar id="copywriter" size={18} />
                카피
              </button>
              <button onClick={() => setRightTab("image")} className={`${tabButton(rightTab === "image")} flex items-center gap-1`}>
                <TeamAvatar id="designer" size={18} />
                이미지
              </button>
              <button onClick={() => setRightTab("review")} className={`${tabButton(rightTab === "review")} flex items-center gap-1`}>
                <TeamAvatar id="reviewer" size={18} />
                검수
                {openIssues(plan).length > 0 && (
                  <span className="ml-1 rounded-full bg-red-100 px-1.5 text-xs text-red-700">{openIssues(plan).length}</span>
                )}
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
              <Preview
                category={category}
                channel={channel}
                plan={plan}
                templateId={templateId}
                onTemplate={setTemplateId}
                onChange={setPlan}
                guide={guide}
                guides={storage !== "none" ? guides : undefined}
                guideId={guide ? guideId : ""}
                onGuide={setGuideId}
                onManageGuides={() => setShowGuides(true)}
                onWidth={(w) => setPageWidth(w === baseChannel.width ? undefined : w)}
              />
            ) : rightTab === "copy" && plan ? (
              <>
              {promo && !plan.skipped?.copy && !plan.sections.every((s) => s.copy) && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3 text-sm" data-skip-copy>
                  <span className="text-gray-600">카피가 이미 정해져 있나요? 챗봇 없이 칸에 직접 넣을 수 있어요.</span>
                  <button onClick={skipCopyStep} className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50">
                    ⏭️ 카피 건너뛰기
                  </button>
                </div>
              )}
              <CopyEditor
                plan={plan}
                category={category}
                onChange={setPlan}
                generating={writingCopy}
                onGenerateAll={() => void generateAllCopy()}
                requestAlternatives={requestAlternatives}
              />
              </>
            ) : rightTab === "image" && plan ? (
              <ImageEditor
                plan={plan}
                settings={imageSettings}
                spentUsd={spentUsd}
                refThumb={reference?.thumb}
                planning={planningImages}
                onPlan={() => void planImages()}
                onChange={setPlan}
                onGenerate={(id, q) => void generateImage(id, q)}
                onGenerateAll={(q) => void generateAllImages(q)}
                onUpload={(id, file, source) => void uploadImage(id, file, source)}
                onRemove={removeImage}
                regenerating={regenerating}
                onRegenerate={(id, instruction) => void regeneratePrompt(id, instruction)}
              />
            ) : rightTab === "review" && plan ? (
              <ReviewPanel
                plan={plan}
                onChange={setPlan}
                reviewing={reviewing}
                onReview={() => void runReview()}
                onGoImage={() => setRightTab("image")}
              />
            ) : plan ? (
              <PlanEditor plan={plan} onChange={setPlan} />
            ) : (
              <div className="mx-auto mt-2 max-w-md text-center text-sm text-gray-500">
                {promo && <PromoStart onStart={startPrepared} />}
                <TeamRoom activity={activity} />
                <p className="mt-5 text-base font-semibold text-gray-700">아직 {promo ? "기획전 기획안" : "기획안"}이 없어요</p>
                <p className="mt-2 leading-relaxed">
                  {promo ? "채팅에서 기획전 이름·기간·혜택·참여 상품을 나눈 뒤" : "채팅에서 제품 이야기를 나누고 사진·문서·참고 URL을 올린 뒤"}
                  <br />
                  <b>📋 기획안 만들기</b>를 누르면 {promo ? "기획전 요약과 섹션 구성안이" : "정보 요약, 제품 DNA, 섹션 구성안이"} 여기에 정리됩니다.
                </p>
                {storage !== "none" && !promo && (
                  <ReferencePicker
                    categoryId={categoryId}
                    categoryLabel={category.label}
                    excludeId={projectId}
                    selected={referenceIds}
                    onChange={setReferenceIds}
                  />
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
