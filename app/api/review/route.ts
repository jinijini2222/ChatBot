import { NextResponse } from "next/server";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, claude, contextText, costHeaders, errorMessage, hasClaudeKey, usageCostUsd } from "@/lib/claude";
import { demoReview } from "@/lib/demo";
import { getCategory, getChannel } from "@/lib/presets";
import { reviewSystemPrompt } from "@/lib/prompts";
import { categoryFor, type WorkKind } from "@/lib/promo";

import { guideText, withGuideWords } from "@/lib/guides";
import { loadEffectiveGuide } from "@/lib/guideStore";
import { ReviewSchema, type ContextItem, type EditablePlan } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

/** 검수에 함께 보낼 수 있는 이미지 수와 크기 (축소본 JPEG) */
const MAX_IMAGES = 12;
const MAX_IMAGE_B64 = 400_000;

interface ReviewRequest {
  kind?: WorkKind;
  plan: EditablePlan;
  context?: ContextItem[];
  category: string;
  guideId?: string;
  channel: string;
  /** 섹션 id → 섹션 이미지 축소본 (JPEG base64, data: 접두사 없이) */
  images?: Record<string, string>;
  /** 판매자가 '괜찮음'으로 넘긴 지난 지적 */
  dismissed?: string[];
}

export async function POST(request: Request) {
  const body = (await request.json()) as ReviewRequest;
  const plan = body.plan;
  const kind: WorkKind = body.kind === "promo" ? "promo" : "detail";
  const category = categoryFor(kind, getCategory(body.category));
  const channel = getChannel(body.channel);
  if (!plan?.sections?.length) {
    return NextResponse.json({ error: "기획안의 섹션이 없습니다." }, { status: 400 });
  }
  if (!plan.sections.some((s) => s.copy)) {
    return NextResponse.json({ error: "카피를 먼저 만들어 주세요." }, { status: 400 });
  }

  const guide = await loadEffectiveGuide(body.guideId);
  if (!hasClaudeKey()) {
    return NextResponse.json({ review: demoReview(plan, withGuideWords(category, guide?.content)) });
  }

  const { productDNA, sections: _s, review: _r, ...summary } = plan;
  const images = body.images ?? {};
  let imageCount = 0;

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    {
      type: "text",
      text: `<기획안 정보>\n${JSON.stringify(summary, null, 2)}\n</기획안 정보>\n\n<제품 DNA>\n${
        productDNA ? JSON.stringify(productDNA) : "(제품 사진 없음)"
      }\n</제품 DNA>\n\n<첨부 자료>\n${contextText(body.context ?? []) || "(없음)"}\n</첨부 자료>\n\n<상세페이지>`,
    },
  ];
  for (const s of plan.sections) {
    content.push({
      type: "text",
      text: `\n## 섹션 id: ${s.id} · ${s.name}\n역할: ${s.goal}\n${
        s.copy ? `카피: ${JSON.stringify(s.copy)}` : "카피: (없음)"
      }\n이미지: ${s.image ? `${s.image.shotType} — ${s.image.concept}${images[s.id] ? " (아래 실제 이미지)" : " (아직 없음)"}` : "(기획 전)"}`,
    });
    const b64 = images[s.id];
    if (b64 && imageCount < MAX_IMAGES && b64.length <= MAX_IMAGE_B64 && /^[A-Za-z0-9+/=]+$/.test(b64)) {
      content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } });
      imageCount++;
    }
  }
  const dismissed = (body.dismissed ?? []).slice(0, 50);
  content.push({
    type: "text",
    text: `\n</상세페이지>\n\n${
      dismissed.length ? `<판매자가 괜찮음으로 넘긴 항목>\n${dismissed.join("\n")}\n</판매자가 괜찮음으로 넘긴 항목>\n\n` : ""
    }${guide ? `${guideText(guide.content, guide.label, "review")}\n가이드(말투·금지어·꼭 쓸 표현·표기·이미지 규칙)를 어긴 곳도 함께 지적하세요.\n\n` : ""}모든 섹션을 검수하세요. sectionId에는 각 섹션의 id를 그대로 넣으세요.`,
  });

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "high", format: betaZodOutputFormat(ReviewSchema) },
      system: [{ type: "text", text: reviewSystemPrompt(category, channel, kind), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("검수를 하지 못했어요. 다시 시도해 주세요.");
    return NextResponse.json({ review: res.parsed_output }, { headers: costHeaders(usageCostUsd(res.usage)) });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
