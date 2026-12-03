import { NextResponse } from "next/server";
import { emptyContent, type Guide } from "@/lib/guides";
import { listGuides, loadGuide, newGuideId, writeGuide } from "@/lib/guideStore";
import { storageDriver } from "@/lib/store";

// 디자인 가이드 목록 · 새로 만들기

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStorage = () => NextResponse.json({ error: "가이드를 저장하려면 서버 저장소(Vercel Blob)가 필요해요." }, { status: 503 });

export async function GET() {
  if (storageDriver() === "none") return NextResponse.json({ guides: [], storage: false });
  try {
    return NextResponse.json({ guides: await listGuides(), storage: true });
  } catch {
    return NextResponse.json({ error: "가이드를 불러오지 못했어요." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (storageDriver() === "none") return noStorage();
  const body = (await req.json().catch(() => ({}))) as { kind?: string; name?: string; brandId?: string; description?: string };
  const name = String(body.name ?? "").trim().slice(0, 60);
  if (!name) return NextResponse.json({ error: "이름을 넣어 주세요." }, { status: 400 });
  const kind = body.kind === "series" ? "series" : "brand";
  if (kind === "series") {
    const brand = body.brandId ? await loadGuide(body.brandId) : null;
    if (!brand || brand.kind !== "brand") return NextResponse.json({ error: "시리즈가 속할 브랜드를 찾을 수 없어요." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const guide: Guide = {
    id: newGuideId(),
    kind,
    ...(kind === "series" ? { brandId: body.brandId } : {}),
    name,
    description: String(body.description ?? "").trim().slice(0, 200) || undefined,
    content: emptyContent(),
    createdAt: now,
    updatedAt: now,
    history: [],
  };
  await writeGuide(guide);
  return NextResponse.json(guide);
}
