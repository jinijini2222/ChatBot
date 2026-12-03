import { CATEGORIES, CHANNELS } from "./presets";
import type { ProjectMeta } from "./store";

// 구글 시트에 들어갈 행 만들기 (네트워크 없이 계산만 — 테스트에서 바로 확인)

export const STATUS_HEADER = [
  "작업 ID",
  "제품명",
  "제품군",
  "판매 채널",
  "템플릿",
  "기획",
  "카피",
  "이미지",
  "검수",
  "섹션 수",
  "예상 비용($)",
  "만든 날",
  "마지막 수정",
  "열기",
];
export const PERF_HEADER = ["기록일", "작업 ID", "제품명", "판매 채널", "기간·메모", "조회수", "주문수", "전환율(%)", "매출(원)", "입력 시각"];

/** 사용자가 쓴 글이 수식으로 실행되지 않도록 (=, +, -, @ 로 시작하면 글자로) */
export function cellText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

const mark = (done: boolean | undefined) => (done ? "완료" : "");
export const label = <T extends { id: string; label: string }>(list: T[], id: string) => list.find((x) => x.id === id)?.label ?? id;
export const kst = (iso: string) =>
  new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Seoul", hour12: false }).slice(0, 16);

export function statusRow(meta: ProjectMeta, appOrigin: string): (string | number)[] {
  const link = `${appOrigin}${meta.kind === "promo" ? "/promo" : "/"}?project=${encodeURIComponent(meta.id)}`;
  return [
    meta.id,
    cellText(meta.kind === "promo" ? `[기획전] ${meta.title}` : meta.title),
    label(CATEGORIES, meta.categoryId),
    label(CHANNELS, meta.channelId),
    meta.templateId ?? "",
    mark(meta.steps.plan),
    mark(meta.steps.copy),
    mark(meta.steps.image),
    mark(meta.steps.review),
    meta.sectionCount,
    Math.round((meta.costUsd ?? 0) * 100) / 100,
    kst(meta.createdAt),
    kst(meta.updatedAt),
    `=HYPERLINK("${link.replace(/"/g, "")}","열기")`,
  ];
}

/** 시트에 보이는 값이 바뀌었는지 (자동 저장마다 시트를 쓰지 않도록) */
export function statusChanged(before: ProjectMeta | null, after: ProjectMeta): boolean {
  if (!before) return true;
  const pick = (m: ProjectMeta) =>
    JSON.stringify([m.title, m.categoryId, m.channelId, m.templateId, m.steps, m.sectionCount, Math.round((m.costUsd ?? 0) * 100)]);
  return pick(before) !== pick(after);
}

export interface PerformanceEntry {
  /** YYYY-MM-DD */
  date: string;
  period: string;
  views: number | null;
  orders: number | null;
  revenue: number | null;
  createdAt: string;
}

export const conversion = (e: Pick<PerformanceEntry, "views" | "orders">) =>
  e.views && e.orders !== null ? Math.round((e.orders / e.views) * 10000) / 100 : null;

