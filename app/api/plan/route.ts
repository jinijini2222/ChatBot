import { NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, claude, contextText, errorMessage, hasClaudeKey, costHeaders, usageCostUsd } from "@/lib/claude";
import { demoPlan } from "@/lib/demo";
import { REFERENCE_RULES, referenceText } from "@/lib/insights";
import { loadReferences } from "@/lib/insightsServer";
import { getCategory, getChannel } from "@/lib/presets";
import { planningSystemPrompt } from "@/lib/prompts";
import { categoryFor, type WorkKind } from "@/lib/promo";

import { addRequiredSections, guideText } from "@/lib/guides";
import { loadEffectiveGuide } from "@/lib/guideStore";
import { PlanSchema, type ContextItem, type EditablePlan } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

interface PlanRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  context: ContextItem[];
  category: string;
  channel: string;
  /** 참고할 잘 팔린 페이지 (작업 ID) */
  referenceIds?: string[];
  /** 디자인 가이드 (브랜드·시리즈) */
  guideId?: string;
  kind?: WorkKind;
}

export async function POST(request: Request) {
  const body = (await request.json()) as PlanRequest;
  const kind: WorkKind = body.kind === "promo" ? "promo" : "detail";
  const category = categoryFor(kind, getCategory(body.category));
  const channel = getChannel(body.channel);
  const context = body.context ?? [];
  const dnaItem = context.find((c) => c.status === "done" && c.dna);
  const references = kind === "promo" ? [] : await loadReferences(body.referenceIds, category.id).catch(() => []);
  const guide = await loadEffectiveGuide(body.guideId);
  const required = (sections: EditablePlan["sections"]) =>
    addRequiredSections(sections, guide?.content, (name, i) => ({
      id: `s${Date.now().toString(36)}g${i}`,
      name,
      goal: "디자인 가이드에서 꼭 넣기로 한 섹션",
      keyMessage: "",
      materials: [],
    }));
  const basedOn = references.length ? references.map((r) => ({ id: r.id, title: r.title, conversion: r.conversion })) : undefined;

  if (!hasClaudeKey()) {
    const demo = demoPlan(category, channel, Boolean(dnaItem));
    return NextResponse.json({ ...demo, sections: required(demo.sections), basedOn });
  }

  const transcript = (body.messages ?? [])
    .filter((m) => m.content.trim())
    .map((m) => `${m.role === "user" ? "판매자" : "기획자"}: ${m.content}`)
    .join("\n\n");
  const attachments = contextText(context);

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(PlanSchema) },
      system: [{ type: "text", text: planningSystemPrompt(category, channel, kind), cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `아래 대화와 첨부 자료를 바탕으로 ${kind === "promo" ? "기획전 페이지" : "상세페이지"} 기획안을 만드세요.

- 섹션은 기본 흐름(${category.sections.join(" → ")})을 출발점으로, 이 ${kind === "promo" ? "기획전" : "제품"}에 맞게 더하거나 빼세요. 6~12개가 적당합니다.
- 판매자가 말하지 않았거나 자료에 없는 수치·효능·인증·순위는 쓰지 말고 [자료 필요: 무엇]으로 표시하세요.
- 제품 사진 분석의 제품 DNA가 있으면 productDNA에 정리하고, 없으면 null로 두세요.
- missing에는 페이지 완성도를 높일 자료를 우선순위 순으로 적으세요.

<대화>
${transcript || "(대화 없음)"}
</대화>

<첨부 자료>
${attachments || "(첨부 없음)"}
</첨부 자료>${
            references.length
              ? `

<참고 페이지>
${REFERENCE_RULES}
- 참고 페이지의 섹션 흐름이 이 제품에도 맞으면 비슷한 순서로 구성하세요.

${referenceText(references)}
</참고 페이지>`
              : ""
          }${guide ? `\n\n${guideText(guide.content, guide.label, "plan")}` : ""}`,
        },
      ],
    });

    if (res.stop_reason === "refusal" || !res.parsed_output) {
      return NextResponse.json({ error: "기획안을 만들지 못했어요. 대화 내용을 조금 더 채운 뒤 다시 시도해 주세요." }, { status: 422 });
    }
    const plan = res.parsed_output;
    const result: EditablePlan = {
      ...plan,
      productDNA: plan.productDNA ?? dnaItem?.dna ?? null,
      basedOn,
      sections: required(plan.sections.map((s, i) => ({ ...s, id: `s${Date.now().toString(36)}${i}` }))),
    };
    return NextResponse.json(result, { headers: costHeaders(usageCostUsd(res.usage)) });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
