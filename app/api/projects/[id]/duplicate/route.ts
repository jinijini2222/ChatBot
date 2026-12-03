import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { loadProject, saveProject, storageDriver, validId } from "@/lib/store";

export const runtime = "nodejs";

/** 작업 복제: 내용·이미지는 그대로, 새 ID와 "(복사본)" 제목 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!validId(id) || storageDriver() === "none") return NextResponse.json({ error: "복제할 수 없어요." }, { status: 400 });
  const state = await loadProject(id).catch(() => null);
  if (!state) return NextResponse.json({ error: "작업을 찾을 수 없어요." }, { status: 404 });

  const newId = `p-${randomUUID().slice(0, 13)}`;
  const now = new Date().toISOString();
  const plan = state.plan ? { ...state.plan, productName: `${state.plan.productName ?? "제목 없는 작업"} (복사본)` } : null;
  const meta = await saveProject({ ...state, id: newId, plan, createdAt: now, updatedAt: now });
  return NextResponse.json(meta);
}
