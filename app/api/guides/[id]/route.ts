import { NextResponse } from "next/server";
import { applyChanges, type GuideChange, type GuideContent } from "@/lib/guides";
import { deleteGuide, listGuides, loadGuide, updateContent, writeGuide } from "@/lib/guideStore";
import { storageDriver } from "@/lib/store";

// 가이드 하나: 읽기 · 고치기(수정안 적용 / 직접 편집 / 이름) · 지우기

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function find(ctx: Ctx) {
  if (storageDriver() === "none") return { error: NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 }) };
  const { id } = await ctx.params;
  const guide = await loadGuide(id);
  if (!guide) return { error: NextResponse.json({ error: "가이드를 찾을 수 없어요." }, { status: 404 }) };
  return { guide };
}

export async function GET(_req: Request, ctx: Ctx) {
  const { guide, error } = await find(ctx);
  return error ?? NextResponse.json(guide);
}

interface PatchBody {
  name?: string;
  description?: string;
  /** 챗봇 수정안 (서버에서 다시 검사) */
  changes?: GuideChange[];
  /** 직접 편집한 전체 내용 */
  content?: GuideContent;
  summary?: string;
}

export async function PATCH(req: Request, ctx: Ctx) {
  const found = await find(ctx);
  if (found.error) return found.error;
  let guide = found.guide;
  const body = (await req.json().catch(() => ({}))) as PatchBody;

  if (body.name !== undefined || body.description !== undefined) {
    const name = String(body.name ?? guide.name).trim().slice(0, 60);
    if (!name) return NextResponse.json({ error: "이름을 넣어 주세요." }, { status: 400 });
    guide = { ...guide, name, description: String(body.description ?? guide.description ?? "").trim().slice(0, 200) || undefined };
    if (!body.changes && !body.content) {
      guide = { ...guide, updatedAt: new Date().toISOString() };
      await writeGuide(guide);
      return NextResponse.json({ guide, rejected: [] });
    }
  }

  if (Array.isArray(body.changes)) {
    const { content, applied, rejected } = applyChanges(guide.content, body.changes.slice(0, 50));
    if (!applied.length) return NextResponse.json({ error: "적용할 수 있는 수정안이 없어요.", rejected }, { status: 400 });
    guide = await updateContent(guide, content, body.summary || `수정 ${applied.length}건`);
    return NextResponse.json({ guide, rejected });
  }
  if (body.content) {
    guide = await updateContent(guide, body.content, body.summary || "직접 편집");
    return NextResponse.json({ guide, rejected: [] });
  }
  return NextResponse.json({ error: "바꿀 내용이 없어요." }, { status: 400 });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const found = await find(ctx);
  if (found.error) return found.error;
  const guide = found.guide;
  // 브랜드를 지우면 그 브랜드의 시리즈도 함께 지움
  const series = guide.kind === "brand" ? (await listGuides()).filter((g) => g.brandId === guide.id) : [];
  for (const s of series) await deleteGuide(s.id);
  await deleteGuide(guide.id);
  return NextResponse.json({ ok: true, deleted: [guide.id, ...series.map((s) => s.id)] });
}
