import { NextResponse, after } from "next/server";
import { sheetsEnabled, statusChanged, upsertStatus } from "@/lib/sheets";
import { deleteProject, loadProject, metaOf, saveProject, storageDriver, validId, type ProjectState } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;

type Ctx = { params: Promise<{ id: string }> };

async function checkId(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!validId(id)) return { error: NextResponse.json({ error: "잘못된 작업 ID입니다." }, { status: 400 }) };
  if (storageDriver() === "none") return { error: NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 }) };
  return { id };
}

export async function GET(_req: Request, ctx: Ctx) {
  const { id, error } = await checkId(ctx);
  if (error) return error;
  const state = await loadProject(id).catch(() => null);
  if (!state) return NextResponse.json({ error: "작업을 찾을 수 없어요." }, { status: 404 });
  return NextResponse.json(state);
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id, error } = await checkId(ctx);
  if (error) return error;
  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: "작업 내용이 너무 커요." }, { status: 413 });
  let state: ProjectState;
  try {
    state = JSON.parse(text) as ProjectState;
    if (!Array.isArray(state.messages) || !Array.isArray(state.context)) throw new Error();
  } catch {
    return NextResponse.json({ error: "작업 내용을 읽지 못했어요." }, { status: 400 });
  }
  try {
    const previous = await loadProject(id).catch(() => null);
    const now = new Date().toISOString();
    const meta = await saveProject({ ...state, id, createdAt: previous?.createdAt ?? state.createdAt ?? now, updatedAt: now });
    // ⑥ 구글 시트: 시트에 보이는 값이 바뀌었을 때만, 응답을 보낸 뒤에 기록
    if (sheetsEnabled() && statusChanged(previous ? metaOf(previous) : null, meta)) {
      const origin = new URL(req.url).origin;
      after(() => upsertStatus(meta, origin).catch((err) => console.error("[sheets] 작업현황 기록 실패:", err.message)));
    }
    return NextResponse.json(meta);
  } catch {
    return NextResponse.json({ error: "서버에 저장하지 못했어요." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id, error } = await checkId(ctx);
  if (error) return error;
  await deleteProject(id);
  return NextResponse.json({ ok: true });
}
