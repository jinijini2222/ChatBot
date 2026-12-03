import { NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, MODEL, claude, contextText, costHeaders, errorMessage, hasClaudeKey, usageCostUsd } from "@/lib/claude";
import { demoCopy } from "@/lib/demo";
import { REFERENCE_RULES, referenceText } from "@/lib/insights";
import { loadReferences } from "@/lib/insightsServer";
import { getCategory, getChannel } from "@/lib/presets";
import { copySystemPrompt } from "@/lib/prompts";
import { categoryFor, type WorkKind } from "@/lib/promo";

import { guideText } from "@/lib/guides";
import { loadEffectiveGuide } from "@/lib/guideStore";
import {
  CopyAllSchema,
  CopyAlternativesSchema,
  type ContextItem,
  type EditablePlan,
  type SectionCopy,
} from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

interface CopyRequest {
  /** all: 전체 섹션 카피 · alternatives: 한 섹션의 대안 3개 */
  mode: "all" | "alternatives";
  plan: EditablePlan;
  context?: ContextItem[];
  category: string;
  guideId?: string;
  channel: string;
  sectionId?: string;
  /** 대안을 만들 때 판매자 요청 (예: "더 짧게", "감성적으로") */
  instruction?: string;
  kind?: WorkKind;
}

/** 카피에 필요한 기획안 정보만 추려 텍스트로 만듭니다 (제품 DNA는 이미지용이라 제외) */
function planText(plan: EditablePlan, withCopy: boolean): string {
  const { productDNA: _dna, sections, review: _review, basedOn: _basedOn, skipped: _skipped, ...summary } = plan;
  return JSON.stringify(
    {
      ...summary,
      sections: sections.map((s) => ({
        id: s.id,
        name: s.name,
        goal: s.goal,
        keyMessage: s.keyMessage,
        ...(withCopy && s.copy ? { currentCopy: s.copy } : {}),
      })),
    },
    null,
    2,
  );
}

export async function POST(request: Request) {
  const body = (await request.json()) as CopyRequest;
  const kind: WorkKind = body.kind === "promo" ? "promo" : "detail";
  const category = categoryFor(kind, getCategory(body.category));
  const channel = getChannel(body.channel);
  const plan = body.plan;
  if (!plan?.sections?.length) {
    return NextResponse.json({ error: "기획안의 섹션이 없습니다." }, { status: 400 });
  }
  const sectionIndex = plan.sections.findIndex((s) => s.id === body.sectionId);
  if (body.mode === "alternatives" && sectionIndex < 0) {
    return NextResponse.json({ error: "섹션을 찾을 수 없습니다." }, { status: 400 });
  }

  if (!hasClaudeKey()) {
    if (body.mode === "all") {
      return NextResponse.json({
        copies: Object.fromEntries(plan.sections.map((s, i) => [s.id, demoCopy(s.name, i)])),
      });
    }
    const name = plan.sections[sectionIndex].name;
    return NextResponse.json({ alternatives: [1, 2, 3].map((v) => demoCopy(name, sectionIndex + 10, v)) });
  }

  const attachments = contextText(body.context ?? []);
  // 기획 때 고른 잘 팔린 페이지의 헤드카피를 말투·길이 참고용으로 (서버에서 다시 읽음)
  const references = await loadReferences(plan.basedOn?.map((r) => r.id), category.id).catch(() => []);
  const guide = await loadEffectiveGuide(body.guideId);
  const guideBlock = guide ? guideText(guide.content, guide.label, "copy") : "";
  const material = `<기획안>\n${planText(plan, body.mode === "alternatives")}\n</기획안>\n\n<첨부 자료>\n${attachments || "(없음)"}\n</첨부 자료>${
    references.length ? `\n\n<참고 페이지>\n${REFERENCE_RULES}\n\n${referenceText(references)}\n</참고 페이지>` : ""
  }${guideBlock ? `\n\n${guideBlock}` : ""
  }`;
  const system = [{ type: "text" as const, text: copySystemPrompt(category, channel, kind), cache_control: { type: "ephemeral" as const } }];

  try {
    if (body.mode === "all") {
      const res = await claude().beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        ...FALLBACK,
        output_config: { effort: "medium", format: betaZodOutputFormat(CopyAllSchema) },
        system,
        messages: [
          {
            role: "user",
            content: `${material}\n\n기획안의 모든 섹션(${plan.sections.length}개)에 카피를 쓰세요. sectionId에는 각 섹션의 id를 그대로 넣으세요.`,
          },
        ],
      });
      if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("카피를 만들지 못했어요. 다시 시도해 주세요.");

      // id가 어긋나면 순서대로 맞춥니다
      const out = res.parsed_output.sections;
      const copies: Record<string, SectionCopy> = {};
      plan.sections.forEach((s, i) => {
        const found = out.find((c) => c.sectionId === s.id) ?? out[i];
        if (found) {
          const { sectionId: _id, ...copy } = found;
          copies[s.id] = copy;
        }
      });
      return NextResponse.json({ copies }, { headers: costHeaders(usageCostUsd(res.usage)) });
    }

    const section = plan.sections[sectionIndex];
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(CopyAlternativesSchema) },
      system,
      messages: [
        {
          role: "user",
          content: `${material}

"${section.name}" 섹션(id: ${section.id})의 카피 대안을 3개 쓰세요. 다른 섹션과 겹치지 않게 하고, 세 대안은 서로 다른 방향(예: 혜택 강조 / 공감형 / 간결형)으로 쓰세요.
${body.instruction?.trim() ? `판매자 요청: ${body.instruction.trim()}` : ""}`,
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("대안을 만들지 못했어요. 다시 시도해 주세요.");
    return NextResponse.json({ alternatives: res.parsed_output.alternatives.slice(0, 3) }, { headers: costHeaders(usageCostUsd(res.usage)) });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
