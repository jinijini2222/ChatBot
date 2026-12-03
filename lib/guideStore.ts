import "server-only";
import { effectiveGuide, normalizeContent, type Guide, type GuideContent, type GuideSummary } from "./guides";
import { deleteFiles, getFile, listFiles, putFile, validId } from "./store";

// 디자인 가이드 저장 (작업물과 같은 서버 저장소: Vercel Blob / 로컬 .data/)

const path = (id: string) => `guides/${id}.json`;
const MAX_HISTORY = 30;

export const newGuideId = () => `g-${crypto.randomUUID().slice(0, 13)}`;

export async function loadGuide(id: string): Promise<Guide | null> {
  if (!validId(id)) return null;
  const file = await getFile(path(id)).catch(() => null);
  if (!file) return null;
  try {
    return JSON.parse(file.data.toString("utf8")) as Guide;
  } catch {
    return null;
  }
}

export async function listGuides(): Promise<GuideSummary[]> {
  const paths = (await listFiles("guides/")).filter((p) => /^guides\/[a-z0-9-]+\.json$/.test(p));
  const guides = await Promise.all(paths.map((p) => loadGuide(p.slice("guides/".length, -".json".length))));
  return guides
    .filter((g): g is Guide => Boolean(g))
    .map(({ history, ...g }) => ({ ...g, versions: history?.length ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

export async function writeGuide(guide: Guide) {
  await putFile(path(guide.id), JSON.stringify(guide), "application/json");
}

/** 내용을 바꾸고, 바꾸기 전 내용을 기록에 남김 */
export async function updateContent(guide: Guide, content: GuideContent, summary: string): Promise<Guide> {
  const next: Guide = {
    ...guide,
    content: normalizeContent(content),
    updatedAt: new Date().toISOString(),
    history: [{ at: guide.updatedAt, summary: summary.slice(0, 200), content: guide.content }, ...(guide.history ?? [])].slice(0, MAX_HISTORY),
  };
  await writeGuide(next);
  return next;
}

export async function deleteGuide(id: string) {
  await deleteFiles([path(id)]);
}

/** 작업에 고른 가이드의 최종 내용 (시리즈면 브랜드와 합침) */
export async function loadEffectiveGuide(id: unknown) {
  if (typeof id !== "string" || !validId(id)) return null;
  const g = await loadGuide(id).catch(() => null);
  if (!g) return null;
  const brand = g.kind === "series" && g.brandId ? await loadGuide(g.brandId).catch(() => null) : null;
  return effectiveGuide(brand ? [g, brand] : [g], id);
}
