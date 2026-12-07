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
  /** 이 섹션 하나만 다시 설계 */
  sectionId?: string;
  /** 다시 설계할 때 판매자 요청 (예: "더 따뜻하게") */
  instruction?: string;
}

export async function POST(request: Request) {
  const body = (await request.json()) as ImagePlanRequest;
  const plan = body.plan;
  if (!plan?.sections?.length) {
    return NextResponse.json({ error: "기획안의 섹션이 없습니다." }, { status: 400 });
  }

  const target = body.sectionId ? plan.sections.find((s) => s.id === body.sectionId) : undefined;
  if (body.sectionId && !target) return NextResponse.json({ error: "섹션을 찾을 수 없습니다." }, { status: 400 });
  const instruction = (body.instruction ?? "").trim().slice(0, 300);

  if (!hasClaudeKey()) {
    const all = demoImagePlan(plan, body.hasReference);
    if (!target) return NextResponse.json({ images: all });
    // 데모: 요청을 가정 맨 앞에 적어 다시 만든 티를 냄
    const one = all[target.id];
    return NextResponse.json({
      images: {
        [target.id]: {
          ...one,
          concept: `${one.concept.replace(/ \(데모\)$/, "")} (다시 만든 데모)`,
          assumptions: [instruction ? `요청 반영: ${instruction} (데모)` : "다시 설계 (데모)", ...(one.assumptions ?? [])],
        },
      },
    });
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
      sections: plan.sections.map((s) => ({
        id: s.id,
        name: s.name,
        goal: s.goal,
        keyMessage: s.keyMessage,
        copy: s.copy,
        // 한 섹션만 다시 만들 때: 다른 섹션 연출과 겹치지 않고 톤을 맞추도록
        ...(target && s.image ? { currentImage: { shotType: s.image.shotType, concept: s.image.concept } } : {}),
      })),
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
          content: `<기획안>\n${material}\n</기획안>\n\n${guideBlock ? `${guideBlock}\n\n` : ""}제품 사진 첨부: ${body.hasReference ? "있음" : "없음 (useReference는 모두 false)"}\n\n${
            target
              ? `"${target.name}" 섹션(id: ${target.id}) 하나만 이미지를 15단계 brief로 다시 설계하세요. items에는 이 섹션 1개만 넣으세요.
- 다른 섹션의 currentImage와 장면·앵글이 겹치지 않게 하고, 페이지 전체 색감·조명 톤은 맞추세요.
- 지금 연출(currentImage)과는 다른 방향으로 더 완성도 높게 설계하세요.${instruction ? `\n- 판매자 요청(가장 우선, 원칙에 어긋나면 그 부분만 빼고 assumptions에 적기): ${instruction}` : ""}`
              : `모든 섹션(${plan.sections.length}개)의 이미지를 15단계 brief로 설계하세요.`
          } sectionId에는 섹션의 id를 그대로 넣으세요.`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("이미지 기획을 만들지 못했어요. 다시 시도해 주세요.");

    const out = res.parsed_output.items;
    const images: Record<string, SectionImage> = {};
    (target ? [target] : plan.sections).forEach((s, i) => {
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
