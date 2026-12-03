import { NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, claude, costHeaders, errorMessage, hasClaudeKey, usageCostUsd } from "@/lib/claude";
import { demoImprove } from "@/lib/demo";
import { MIN_VIEWS, REFERENCE_RULES, gradeOf, referenceText, summarize } from "@/lib/insights";
import { projectsWithPerf, readEntries, referencesFor } from "@/lib/insightsServer";
import { getCategory, getChannel } from "@/lib/presets";
import { improveSystemPrompt } from "@/lib/prompts";
import { categoryFor, type WorkKind } from "@/lib/promo";

import { guideText } from "@/lib/guides";
import { loadEffectiveGuide } from "@/lib/guideStore";
import { ImproveSchema, type SectionCopy } from "@/lib/schemas";
import { loadProject, storageDriver, validId } from "@/lib/store";

// 성과 기반 개선 제안: 실제 성과 + 지금 카피 + 같은 제품군에서 잘 팔린 페이지를 보고 고칠 곳을 제안합니다.

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!validId(id)) return NextResponse.json({ error: "잘못된 작업 ID입니다." }, { status: 400 });
  if (storageDriver() === "none") return NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 });

  const state = await loadProject(id).catch(() => null);
  if (!state) return NextResponse.json({ error: "작업을 찾을 수 없어요." }, { status: 404 });
  const sections = (state.plan?.sections ?? []) as { name: string; goal?: string; copy?: SectionCopy }[];
  if (!sections.length) return NextResponse.json({ error: "기획안이 없는 작업이에요." }, { status: 400 });
  const perf = summarize(await readEntries(id));
  if (!perf || perf.conversion === null) {
    return NextResponse.json({ error: "조회수와 주문수를 먼저 기록해 주세요." }, { status: 400 });
  }

  const { rates } = await projectsWithPerf();
  const avg = rates[state.categoryId];
  const grade = gradeOf(perf, avg);
  const kind: WorkKind = state.kind === "promo" ? "promo" : "detail";
  const { references } = await referencesFor(state.categoryId, id, 1, kind);
  const category = categoryFor(kind, getCategory(state.categoryId));
  const channel = getChannel(state.channelId);

  if (!hasClaudeKey()) {
    return NextResponse.json(demoImprove(sections, perf, grade, avg?.rate ?? null, references[0] ?? null));
  }

  const guide = await loadEffectiveGuide(state.guideId);
  const page = sections
    .map((s, i) =>
      [
        `${i + 1}. ${s.name}${s.goal ? ` (역할: ${s.goal})` : ""}`,
        s.copy
          ? `   헤드카피: ${s.copy.headline}\n   소제목: ${s.copy.subhead}\n   본문: ${s.copy.body}${s.copy.bullets.length ? `\n   포인트: ${s.copy.bullets.join(" / ")}` : ""}`
          : "   (카피 없음)",
      ].join("\n"),
    )
    .join("\n");
  const numbers = [
    `누적 조회수 ${perf.basisViews.toLocaleString("ko-KR")}, 주문수 ${perf.basisOrders.toLocaleString("ko-KR")}, 전환율 ${perf.conversion}%, 매출 ${perf.revenue.toLocaleString("ko-KR")}원 (기록 ${perf.records}건, 마지막 ${perf.lastDate})`,
    avg && avg.count >= 2 ? `같은 제품군 평균 전환율 ${avg.rate}% (비교한 작업 ${avg.count}개) → 이 페이지는 ${grade ?? "비교 불가"}` : "같은 제품군에 비교할 작업이 아직 부족합니다.",
    perf.basisViews < MIN_VIEWS ? `조회수가 ${MIN_VIEWS}회보다 적어 우연일 수 있습니다.` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(ImproveSchema) },
      system: [{ type: "text", text: improveSystemPrompt(category, channel, kind), cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `<성과>\n${numbers}\n</성과>\n\n<지금 상세페이지>\n${page}\n</지금 상세페이지>\n\n${
            references.length ? `<참고 페이지>\n${REFERENCE_RULES}\n\n${referenceText(references)}\n</참고 페이지>\n\n` : ""
          }${guide ? `${guideText(guide.content, guide.label, "copy")}\n고칠 카피도 이 가이드를 지키세요.\n\n` : ""}전환율을 높이기 위해 고칠 곳을 효과가 클 것부터 3~6개 제안하세요.`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("개선 제안을 만들지 못했어요. 다시 시도해 주세요.");
    return NextResponse.json(res.parsed_output, { headers: costHeaders(usageCostUsd(res.usage)) });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
