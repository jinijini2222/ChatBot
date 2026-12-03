import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { del, get, list, put } from "@vercel/blob";
import { reviewDone } from "./review";
import type { Review } from "./schemas";

// 작업물·이미지 서버 저장소.
// - Vercel: Blob 저장소(비공개). 둘 중 하나가 있으면 사용
//   · BLOB_STORE_ID: 새 연결 방식 — 열쇠 없이 Vercel이 배포마다 주는 OIDC 토큰으로 인증
//   · BLOB_READ_WRITE_TOKEN: 예전 연결 방식의 열쇠
// - 로컬 개발: 프로젝트 폴더의 .data/ 에 파일로 저장
// - Vercel인데 Blob이 없으면 서버 저장 끔 (브라우저에만 저장)

export type StorageDriver = "blob" | "file" | "none";

export function storageDriver(): StorageDriver {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return "blob";
  if (!process.env.VERCEL) return "file";
  return "none";
}

const DATA_DIR = process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");

/** 경로 조작 방지: 영문 소문자·숫자·하이픈만 */
export const validId = (id: string) => /^[a-z0-9-]{6,64}$/.test(id);

async function streamToBuffer(stream: ReadableStream<Uint8Array>) {
  return Buffer.from(await new Response(stream).arrayBuffer());
}

export async function putFile(pathname: string, body: Buffer | string, contentType: string) {
  const driver = storageDriver();
  if (driver === "blob") {
    await put(pathname, body, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType });
  } else if (driver === "file") {
    const file = path.join(DATA_DIR, pathname);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
    await fs.writeFile(`${file}.type`, contentType);
  } else {
    throw new Error("서버 저장소가 연결되어 있지 않습니다.");
  }
}

export async function getFile(pathname: string): Promise<{ data: Buffer; contentType: string } | null> {
  const driver = storageDriver();
  if (driver === "blob") {
    const res = await get(pathname, { access: "private", useCache: false }).catch(() => null);
    if (!res || res.statusCode !== 200) return null;
    return { data: await streamToBuffer(res.stream), contentType: res.blob.contentType };
  }
  if (driver === "file") {
    const file = path.join(DATA_DIR, pathname);
    try {
      const [data, contentType] = await Promise.all([fs.readFile(file), fs.readFile(`${file}.type`, "utf8")]);
      return { data, contentType };
    } catch {
      return null;
    }
  }
  return null;
}

export async function listFiles(prefix: string): Promise<string[]> {
  const driver = storageDriver();
  if (driver === "blob") {
    const out: string[] = [];
    let cursor: string | undefined;
    do {
      const res = await list({ prefix, cursor, limit: 1000 });
      out.push(...res.blobs.map((b) => b.pathname));
      cursor = res.hasMore ? res.cursor : undefined;
    } while (cursor);
    return out;
  }
  if (driver === "file") {
    const walk = async (dir: string): Promise<string[]> => {
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
      const nested = await Promise.all(
        entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : Promise.resolve([path.join(dir, e.name)]))),
      );
      return nested.flat();
    };
    return (await walk(path.join(DATA_DIR, prefix)))
      .filter((f) => !f.endsWith(".type"))
      .map((f) => path.relative(DATA_DIR, f).split(path.sep).join("/"));
  }
  return [];
}

export async function deleteFiles(pathnames: string[]) {
  if (!pathnames.length) return;
  const driver = storageDriver();
  if (driver === "blob") await del(pathnames);
  if (driver === "file") {
    await Promise.all(
      pathnames.flatMap((p) => [fs.rm(path.join(DATA_DIR, p), { force: true }), fs.rm(path.join(DATA_DIR, `${p}.type`), { force: true })]),
    );
  }
}

// ---------- 작업물 ----------

export interface ProjectMeta {
  id: string;
  /** detail: 상세페이지 · promo: 기획전 (없으면 상세페이지) */
  kind?: "detail" | "promo";
  title: string;
  categoryId: string;
  channelId: string;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  steps: { plan: boolean; copy: boolean; image: boolean; review?: boolean };
  sectionCount: number;
  /** 예상 비용 합계 (USD) */
  costUsd?: number;
}

export interface ProjectState {
  id: string;
  kind?: "detail" | "promo";
  categoryId: string;
  channelId: string;
  templateId?: string;
  /** 디자인 가이드 (브랜드·시리즈) */
  guideId?: string;
  /** 상세페이지 폭 (채널이 여러 폭을 허용할 때) */
  pageWidth?: number;
  messages: unknown[];
  context: unknown[];
  plan: {
    productName?: string;
    sections: { copy?: unknown; image?: { shotType?: string; imageId?: string } }[];
    review?: Pick<Review, "issues">;
  } | null;
  cost?: { claude?: number; images?: number };
  createdAt?: string;
  updatedAt?: string;
}

const statePath = (id: string) => `projects/${id}/state.json`;
const metaPath = (id: string) => `projects/${id}/meta.json`;

function titleOf(state: ProjectState): string {
  const name = state.plan?.productName?.trim();
  if (name) return name;
  const first = (state.messages ?? []).find(
    (m): m is { role: string; content: string } =>
      typeof m === "object" && m !== null && (m as { role?: string }).role === "user",
  );
  return first ? first.content.slice(0, 30) : "제목 없는 작업";
}

export function metaOf(state: ProjectState): ProjectMeta {
  const sections = state.plan?.sections ?? [];
  const imageTargets = sections.filter((s) => s.image && s.image.shotType !== "이미지 없음");
  return {
    id: state.id,
    ...(state.kind === "promo" ? { kind: "promo" as const } : {}),
    title: titleOf(state),
    categoryId: state.categoryId,
    channelId: state.channelId,
    templateId: state.templateId,
    createdAt: state.createdAt ?? new Date().toISOString(),
    updatedAt: state.updatedAt ?? new Date().toISOString(),
    steps: {
      plan: Boolean(state.plan),
      copy: sections.length > 0 && sections.every((s) => s.copy),
      image: imageTargets.length > 0 && imageTargets.every((s) => s.image?.imageId),
      review: reviewDone(state.plan),
    },
    sectionCount: sections.length,
    costUsd: (state.cost?.claude ?? 0) + (state.cost?.images ?? 0),
  };
}

export async function saveProject(state: ProjectState): Promise<ProjectMeta> {
  const meta = metaOf(state);
  await putFile(statePath(state.id), JSON.stringify(state), "application/json");
  await putFile(metaPath(state.id), JSON.stringify(meta), "application/json");
  return meta;
}

export async function loadProject(id: string): Promise<ProjectState | null> {
  const file = await getFile(statePath(id));
  return file ? (JSON.parse(file.data.toString("utf8")) as ProjectState) : null;
}

export async function listProjects(): Promise<ProjectMeta[]> {
  const paths = (await listFiles("projects/")).filter((p) => p.endsWith("/meta.json"));
  const metas = await Promise.all(
    paths.map(async (p) => {
      const file = await getFile(p);
      try {
        return file ? (JSON.parse(file.data.toString("utf8")) as ProjectMeta) : null;
      } catch {
        return null;
      }
    }),
  );
  return metas.filter((m): m is ProjectMeta => Boolean(m)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 작업물만 지웁니다. 이미지는 복제본과 함께 쓸 수 있어 남겨 둡니다. */
export async function deleteProject(id: string) {
  await deleteFiles([statePath(id), metaPath(id), `projects/${id}/performance.json`]);
}

// ---------- 이미지 ----------

export const imagePath = (id: string) => `images/${id}`;
