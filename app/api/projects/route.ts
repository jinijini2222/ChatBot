import { NextResponse } from "next/server";
import { listProjects, storageDriver } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const driver = storageDriver();
  if (driver === "none") return NextResponse.json({ driver, projects: [] });
  try {
    return NextResponse.json({ driver, projects: await listProjects() });
  } catch {
    return NextResponse.json({ error: "작업 목록을 불러오지 못했어요." }, { status: 500 });
  }
}
