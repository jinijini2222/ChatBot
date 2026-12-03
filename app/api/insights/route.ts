import { NextResponse } from "next/server";
import { referencesFor } from "@/lib/insightsServer";
import { storageDriver } from "@/lib/store";

// 새 작업에 참고할 잘 팔린 페이지 (같은 제품군, 전환율 높은 순)

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (storageDriver() === "none") return NextResponse.json({ references: [], categoryRate: null });
  const url = new URL(req.url);
  const category = url.searchParams.get("category") ?? "";
  const exclude = url.searchParams.get("exclude") ?? "";
  try {
    return NextResponse.json(await referencesFor(category, exclude));
  } catch {
    return NextResponse.json({ error: "성과 기록을 불러오지 못했어요." }, { status: 500 });
  }
}
