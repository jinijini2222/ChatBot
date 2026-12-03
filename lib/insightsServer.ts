import "server-only";
import { categoryRates, gradeOf, pickReferences, summarize, type Grade, type PerfSummary, type ReferenceDigest } from "./insights";
import type { PerformanceEntry } from "./sheetRows";
import { getFile, listFiles, listProjects, loadProject, validId, type ProjectMeta, type ProjectState } from "./store";

// 성과 기록을 작업 목록·참고 페이지·개선 제안에 쓰기 위해 모아 읽습니다.

export const perfPath = (id: string) => `projects/${id}/performance.json`;

export async function readEntries(id: string): Promise<PerformanceEntry[]> {
  const file = await getFile(perfPath(id)).catch(() => null);
  if (!file) return [];
  try {
    const data = JSON.parse(file.data.toString("utf8"));
    return Array.isArray(data) ? (data as PerformanceEntry[]) : [];
  } catch {
    return [];
  }
}

export type MetaWithPerf = ProjectMeta & { perf?: PerfSummary | null; grade?: Grade | null };

/** 작업 목록 + 성과 요약 + 같은 제품군 대비 등급 */
export async function projectsWithPerf(): Promise<{ projects: MetaWithPerf[]; rates: Record<string, { rate: number; count: number }> }> {
  const [metas, files] = await Promise.all([listProjects(), listFiles("projects/")]);
  const hasPerf = new Set(files.filter((f) => f.endsWith("/performance.json")).map((f) => f.split("/")[1]));
  const projects: MetaWithPerf[] = await Promise.all(
    metas.map(async (m) => (hasPerf.has(m.id) ? { ...m, perf: summarize(await readEntries(m.id)) } : m)),
  );
  const rates = categoryRates(projects);
  for (const p of projects) p.grade = gradeOf(p.perf, rates.get(p.categoryId));
  return { projects, rates: Object.fromEntries(rates) };
}

function digestOf(state: ProjectState, meta: MetaWithPerf): ReferenceDigest {
  const sections = (state.plan?.sections ?? []) as { name?: string; copy?: { headline?: string; subhead?: string } }[];
  return {
    id: meta.id,
    title: meta.title,
    channelId: meta.channelId,
    conversion: meta.perf?.conversion ?? 0,
    views: meta.perf?.basisViews ?? 0,
    orders: meta.perf?.basisOrders ?? 0,
    sections: sections.slice(0, 16).map((s) => ({
      name: String(s.name ?? "").slice(0, 40),
      headline: s.copy?.headline ? String(s.copy.headline).slice(0, 80) : undefined,
      subhead: s.copy?.subhead ? String(s.copy.subhead).slice(0, 120) : undefined,
    })),
  };
}

async function digests(metas: MetaWithPerf[]): Promise<ReferenceDigest[]> {
  const out = await Promise.all(
    metas.map(async (m) => {
      const state = await loadProject(m.id).catch(() => null);
      return state?.plan?.sections?.length ? digestOf(state, m) : null;
    }),
  );
  return out.filter((d): d is ReferenceDigest => Boolean(d));
}

/** 이 제품군에서 참고할 만한 잘 팔린 페이지 */
export async function referencesFor(categoryId: string, excludeId = "", limit = 3, kind: "detail" | "promo" = "detail") {
  const { projects, rates } = await projectsWithPerf();
  return { references: await digests(pickReferences(projects, categoryId, excludeId, limit, kind)), categoryRate: rates[categoryId] ?? null };
}

/** 기획·카피 요청에 붙은 참고 페이지 id를 서버에서 다시 읽음 (브라우저가 보낸 내용은 믿지 않음) */
export async function loadReferences(ids: unknown, categoryId: string): Promise<ReferenceDigest[]> {
  if (!Array.isArray(ids)) return [];
  const wanted = ids.filter((id): id is string => typeof id === "string" && validId(id)).slice(0, 3);
  if (!wanted.length) return [];
  const { projects } = await projectsWithPerf();
  const metas = wanted
    .map((id) => projects.find((p) => p.id === id))
    .filter((m): m is MetaWithPerf => Boolean(m && m.categoryId === categoryId && (m.kind ?? "detail") === "detail" && m.perf));
  return digests(metas);
}
