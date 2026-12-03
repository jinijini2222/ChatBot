import { NextResponse } from "next/server";
import { loadGuide, updateContent } from "@/lib/guideStore";
import { storageDriver } from "@/lib/store";

// 기록에서 예전 내용으로 되돌리기 (되돌린 것도 기록에 남아 다시 되돌릴 수 있음)

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (storageDriver() === "none") return NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 });
  const { id } = await ctx.params;
  const guide = await loadGuide(id);
  if (!guide) return NextResponse.json({ error: "가이드를 찾을 수 없어요." }, { status: 404 });
  const { at } = (await req.json().catch(() => ({}))) as { at?: string };
  const version = guide.history?.find((v) => v.at === at);
  if (!version) return NextResponse.json({ error: "그 기록을 찾을 수 없어요." }, { status: 404 });
  const when = new Date(version.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return NextResponse.json({ guide: await updateContent(guide, version.content, `${when} 내용으로 되돌림`) });
}
