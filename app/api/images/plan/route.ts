import { NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, claude, costHeaders, errorMessage, hasClaudeKey, usageCostUsd } from "@/lib/claude";
import { demoImagePlan } from "@/lib/demo";
import { getCategory, getChannel } from "@/lib/presets";
import { imageSystemPrompt } from "@/lib/prompts";
import { categoryFor, type WorkKind } from "@/lib/promo";

import { guideText } from "@/lib/guides";
import { briefToPrompt } from "@/lib/images";
import { loadEffectiveGuide } from "@/lib/guideStore";
import { ImagePlanSchema, type EditablePlan, type SectionImage } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

interface ImagePlanRequest {
  kind?: WorkKind;
  plan: EditablePlan;
  category: string;
  guideId?: string;
  channel: string;
  /** 제품 사진이 첨부되어 있는지 (참조 생성 가능 여부) */
  hasReference: boolean;
}

export async function POST(request: Request) {
  const body = (await request.json()) as ImagePlanRequest;
  const plan = body.plan;
  if (!plan?.sections?.length) {
    return NextResponse.json({ error: "기획안의 섹션이 없습니다." }, { status: 400 });
  }

  if (!hasClaudeKey()) {
    return NextResponse.json({ images: demoImagePlan(plan, body.hasReference) });
  }

  const guide = await loadEffectiveGuide(body.guideId);
  const guideBlock = guide ? guideText(guide.content, guide.label, "image") : "";
  const material = JSON.stringify(
    {
      productName: plan.productName,
      oneLiner: plan.oneLiner,
      target: plan.target,
      tone: plan.tone,
      productDNA: plan.productDNA ?? "(제품 사진 없음 — 제품 형태·색·로고 세부를 지어내지 말 것)",
      sections: plan.sections.map((s) => ({ id: s.id, name: s.name, goal: s.goal, keyMessage: s.keyMessage, copy: s.copy })),
    },
    null,
    2,
  );

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 20000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(ImagePlanSchema) },
      system: [
        {
          type: "text",
          text: imageSystemPrompt(categoryFor(body.kind, getCategory(body.category)), getChannel(body.channel), body.kind === "promo" ? "promo" : "detail"),
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [
        {
          role: "user",
          content: `<기획안>\n${material}\n</기획안>\n\n${guideBlock ? `${guideBlock}\n\n` : ""}제품 사진 첨부: ${body.hasReference ? "있음" : "없음 (useReference는 모두 false)"}\n\n모든 섹션(${plan.sections.length}개)의 이미지를 15단계 brief로 설계하세요. sectionId에는 각 섹션의 id를 그대로 넣으세요.`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("이미지 기획을 만들지 못했어요. 다시 시도해 주세요.");

    const out = res.parsed_output.items;
    const images: Record<string, SectionImage> = {};
    plan.sections.forEach((s, i) => {
      const found = out.find((x) => x.sectionId === s.id) ?? out[i];
      if (found) {
        const { sectionId: _id, ...image } = found;
        const prompt = image.shotType === "이미지 없음" ? "" : briefToPrompt(image.brief, image.aspect);
        images[s.id] = { ...image, gptPrompt: prompt, dropshotPrompt: prompt, useReference: body.hasReference && image.useReference };
      }
    });
    return NextResponse.json({ images }, { headers: costHeaders(usageCostUsd(res.usage)) });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
