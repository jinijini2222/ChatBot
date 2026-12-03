import { NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type Anthropic from "@anthropic-ai/sdk";
import { FALLBACK, MODEL, claude, costHeaders, errorMessage, hasClaudeKey, usageCostUsd } from "@/lib/claude";
import { FIELDS, FIELD_KEYS, applyChanges, displayValue, type GuideChange, type GuideContent } from "@/lib/guides";
import { loadGuide } from "@/lib/guideStore";
import { demoGuideChat } from "@/lib/guideDemo";
import { guideSystemPrompt } from "@/lib/prompts";
import { GuideChatSchema } from "@/lib/schemas";
import { TEAM } from "@/lib/team";
import { storageDriver } from "@/lib/store";

// 디자인 가이드 챗봇: 말로 요청하면 가이드 수정안을 냅니다. (적용은 판매자가 확인한 뒤 PATCH로)

export const runtime = "nodejs";
export const maxDuration = 300;

interface ChatBody {
  guideId: string;
  messages: { role: "user" | "assistant"; content: string }[];
  /** 기존 브랜드 가이드 문서(PDF)나 이미지 */
  file?: { name: string; mediaType: string; data: string };
}

const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
const MAX_FILE = 4 * 1024 * 1024;

const FIELD_LIST = FIELD_KEYS.map((k) => {
  const d = FIELDS[k];
  const extra =
    d.kind === "enum"
      ? ` (${d.options!.join(" | ")})`
      : d.kind === "number"
        ? ` (${d.min}~${d.max})`
        : d.kind === "color"
          ? " (#RRGGBB)"
          : d.kind === "list"
            ? " (목록: add/remove)"
            : "";
  return `- ${k} — ${d.label}${extra}${d.hint ? `. ${d.hint}` : ""}`;
}).join("\n");

const contentText = (c: GuideContent) =>
  FIELD_KEYS.map((k) => `- ${k}: ${displayValue(k, FIELDS[k].get(c))}`).join("\n");

export async function POST(request: Request) {
  if (storageDriver() === "none") return NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as ChatBody;
  const guide = await loadGuide(String(body.guideId ?? ""));
  if (!guide) return NextResponse.json({ error: "가이드를 찾을 수 없어요." }, { status: 404 });
  const messages = (body.messages ?? []).filter((m) => typeof m?.content === "string" && m.content.trim()).slice(-12);
  const last = messages.at(-1);
  if (!last || last.role !== "user") return NextResponse.json({ error: "요청을 적어 주세요." }, { status: 400 });

  const file = body.file;
  if (file) {
    if (!FILE_TYPES.includes(file.mediaType as (typeof FILE_TYPES)[number])) {
      return NextResponse.json({ error: "가이드 문서는 PDF나 이미지(JPG·PNG·WEBP)만 올릴 수 있어요." }, { status: 415 });
    }
    if (!file.data || file.data.length * 0.75 > MAX_FILE) return NextResponse.json({ error: "파일은 4MB까지 올릴 수 있어요." }, { status: 413 });
  }

  const check = (out: { reply: string; changes: GuideChange[] }, headers?: HeadersInit) => {
    // 수정안을 미리 검사해, 적용할 수 없는 것은 따로 알려 줌
    const { applied, rejected } = applyChanges(guide.content, out.changes);
    return NextResponse.json({ reply: out.reply, changes: applied, rejected }, { headers });
  };

  if (!hasClaudeKey()) return check(demoGuideChat(last.content));

  const brand = guide.kind === "series" && guide.brandId ? await loadGuide(guide.brandId) : null;
  const intro = `<지금 가이드: ${guide.kind === "brand" ? "브랜드" : "제품 시리즈"} "${guide.name}">
${contentText(guide.content)}
</지금 가이드>${
    brand
      ? `\n\n<물려받는 브랜드 가이드: "${brand.name}"> (시리즈에서 비워 둔 값은 이 값을 따름)\n${contentText(brand.content)}\n</물려받는 브랜드 가이드>`
      : ""
  }`;

  const history = messages.slice(0, -1).map((m) => `${m.role === "user" ? "판매자" : "가이드 담당"}: ${m.content}`).join("\n\n");
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (file) {
    content.push(
      file.mediaType === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: file.data }, title: file.name }
        : {
            type: "image",
            source: { type: "base64", media_type: file.mediaType as "image/jpeg" | "image/png" | "image/webp", data: file.data },
          },
    );
  }
  content.push({
    type: "text",
    text: `${intro}${history ? `\n\n<이전 대화>\n${history}\n</이전 대화>` : ""}${file ? `\n\n첨부: ${file.name} (기존 브랜드 가이드 자료)` : ""}

판매자 요청: ${last.content}`,
  });

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(GuideChatSchema) },
      system: [{ type: "text", text: `${guideSystemPrompt(FIELD_LIST)}\n\n## 말투\n${TEAM.guide.voice}`, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("수정안을 만들지 못했어요. 다시 말해 주세요.");
    return check(res.parsed_output, costHeaders(usageCostUsd(res.usage)));
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}
