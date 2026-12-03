import { NextResponse } from "next/server";
import { projectsWithPerf } from "@/lib/insightsServer";
import { storageDriver } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const driver = storageDriver();
  if (driver === "none") return NextResponse.json({ driver, projects: [] });
  try {
    return NextResponse.json({ driver, ...(await projectsWithPerf()) });
  } catch {
    return NextResponse.json({ error: "작업 목록을 불러오지 못했어요." }, { status: 500 });
  }
}
