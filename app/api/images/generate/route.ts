import { NextResponse } from "next/server";
import OpenAI, { toFile } from "openai";
import { demoImageSvg } from "@/lib/demo";
import { ASPECT_SIZE, gptPromptWithDNA, imageSettingsFromEnv, type ImageQuality } from "@/lib/images";
import type { Aspect, ProductDNA } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

interface GenerateRequest {
  prompt: string;
  aspect: Aspect;
  quality: ImageQuality;
  dna: ProductDNA | null;
  /** 제품 사진 (base64 JPEG). 있으면 참조해서 생성 */
  reference?: string;
  /** 데모 이미지에 표시할 정보 */
  label?: string;
}

let client: OpenAI | null = null;
const openai = () => (client ??= new OpenAI());

function openaiError(err: unknown): string {
  if (err instanceof OpenAI.AuthenticationError) return "OpenAI API 키가 올바르지 않습니다. Vercel 환경 변수 OPENAI_API_KEY를 확인해 주세요.";
  if (err instanceof OpenAI.RateLimitError) return "요청이 많거나 OpenAI 사용 한도에 도달했어요. 잠시 후 다시 시도하거나 결제 한도를 확인해 주세요.";
  if (err instanceof OpenAI.BadRequestError) {
    const msg = err.message ?? "";
    if (/safety|moderation|policy/i.test(msg)) return "이미지 안전 정책에 걸렸어요. 프롬프트를 조금 바꿔 다시 시도해 주세요.";
    return `요청이 올바르지 않아요: ${msg}`;
  }
  if (err instanceof OpenAI.NotFoundError) return "이미지 모델을 찾을 수 없어요. OPENAI_IMAGE_MODEL 값을 확인해 주세요.";
  if (err instanceof OpenAI.APIConnectionError) return "OpenAI 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
  if (err instanceof OpenAI.APIError) return `OpenAI 오류 (${err.status ?? "?"}): ${err.message}`;
  return "이미지를 만들지 못했어요. 다시 시도해 주세요.";
}

export async function POST(request: Request) {
  const body = (await request.json()) as GenerateRequest;
  if (!body.prompt?.trim()) return NextResponse.json({ error: "프롬프트가 비어 있어요." }, { status: 400 });

  const settings = imageSettingsFromEnv();
  const quality: ImageQuality = ["low", "medium", "high"].includes(body.quality) ? body.quality : "medium";
  const aspect: Aspect = body.aspect in ASPECT_SIZE ? body.aspect : "portrait";
  const estimatedUsd = settings.prices[quality];

  if (settings.demo) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ image: demoImageSvg(aspect, body.label ?? ""), estimatedUsd: 0, demo: true });
  }

  const prompt = gptPromptWithDNA(body.prompt, body.dna ?? null, Boolean(body.reference));
  const common = {
    model: settings.model,
    prompt,
    size: ASPECT_SIZE[aspect] as "1024x1536",
    quality,
    output_format: "jpeg" as const,
    output_compression: 85,
    n: 1,
  };

  try {
    const res = body.reference
      ? await openai().images.edit({
          ...common,
          image: await toFile(Buffer.from(body.reference, "base64"), "product.jpg", { type: "image/jpeg" }),
        })
      : await openai().images.generate(common);
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new Error("no image");
    return NextResponse.json({ image: `data:image/jpeg;base64,${b64}`, estimatedUsd, usage: res.usage ?? null });
  } catch (err) {
    return NextResponse.json({ error: openaiError(err) }, { status: 500 });
  }
}
