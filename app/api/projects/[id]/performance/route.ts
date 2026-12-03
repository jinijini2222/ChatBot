import { NextResponse } from "next/server";
import { gradeOf, summarize } from "@/lib/insights";
import { perfPath, projectsWithPerf, readEntries } from "@/lib/insightsServer";
import { appendPerformance, sheetsEnabled, type PerformanceEntry } from "@/lib/sheets";
import { loadProject, metaOf, putFile, storageDriver, validId } from "@/lib/store";

// 작업별 성과 기록. 작업 내용(state.json)과 따로 저장해 자동 저장과 서로 덮어쓰지 않습니다.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** 누적 성과와 같은 제품군 평균 대비 등급 */
async function overview(id: string, entries: PerformanceEntry[]) {
  const summary = summarize(entries);
  const { projects, rates } = await projectsWithPerf().catch(() => ({ projects: [], rates: {} as Record<string, { rate: number; count: number }> }));
  const categoryId = projects.find((p) => p.id === id)?.categoryId ?? "";
  const categoryRate = rates[categoryId] ?? null;
  return { summary, categoryRate, grade: gradeOf(summary, categoryRate ?? undefined) };
}

async function check(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!validId(id)) return { error: NextResponse.json({ error: "잘못된 작업 ID입니다." }, { status: 400 }) };
  if (storageDriver() === "none") return { error: NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 }) };
  return { id };
}

export async function GET(_req: Request, ctx: Ctx) {
  const { id, error } = await check(ctx);
  if (error) return error;
  const entries = await readEntries(id);
  return NextResponse.json({ entries, ...(await overview(id, entries)) });
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[,\s원]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

export async function POST(req: Request, ctx: Ctx) {
  const { id, error } = await check(ctx);
  if (error) return error;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const date = String(body.date ?? "");
  const entry: PerformanceEntry = {
    date,
    period: String(body.period ?? "").slice(0, 200),
    views: num(body.views),
    orders: num(body.orders),
    revenue: num(body.revenue),
    createdAt: new Date().toISOString(),
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "기록일을 확인해 주세요." }, { status: 400 });
  if ([entry.views, entry.orders, entry.revenue].some((v) => Number.isNaN(v))) {
    return NextResponse.json({ error: "숫자 칸에는 0 이상의 숫자만 넣어 주세요." }, { status: 400 });
  }
  if (entry.views === null && entry.orders === null && entry.revenue === null && !entry.period.trim()) {
    return NextResponse.json({ error: "기록할 내용을 하나 이상 넣어 주세요." }, { status: 400 });
  }
  const state = await loadProject(id).catch(() => null);
  if (!state) return NextResponse.json({ error: "작업을 찾을 수 없어요. 먼저 저장된 작업인지 확인해 주세요." }, { status: 404 });

  const entries = [...(await readEntries(id)), entry].slice(-500);
  await putFile(perfPath(id), JSON.stringify(entries), "application/json");

  // 시트 기록은 기다렸다가 결과를 알려 줌 (판매자가 시트에 들어갔는지 바로 알 수 있도록)
  let sheet: "saved" | "off" | "error" = "off";
  let sheetError: string | undefined;
  if (sheetsEnabled()) {
    try {
      await appendPerformance(metaOf(state), entry);
      sheet = "saved";
    } catch (err) {
      sheet = "error";
      sheetError = err instanceof Error ? err.message : "구글 시트에 기록하지 못했어요.";
    }
  }
  return NextResponse.json({ entries, ...(await overview(id, entries)), sheet, sheetError });
}
