import Anthropic from "@anthropic-ai/sdk";
import { demoReply, demoStream } from "@/lib/demo";
import { getCategory, getChannel } from "@/lib/presets";
import { planningSystemPrompt } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 300;

const MODEL = "claude-opus-5-5";

interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  category: string;
  channel: string;
}

export async function POST(request: Request) {
  const body = (await request.json()) as ChatRequest;
  const category = getCategory(body.category);
  const channel = getChannel(body.channel);
  const messages = (body.messages ?? []).filter((m) => m.content.trim());

  const headers = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };

  // 데모 모드: API 키가 없으면 샘플 대화로 응답
  if (!process.env.ANTHROPIC_API_KEY) {
    // 0번째 응답(인사)은 화면에 미리 표시되므로, 사용자 메시지 수가 곧 다음 단계 번호입니다.
    const turn = messages.filter((m) => m.role === "user").length;
    return new Response(demoStream(demoReply(turn, category, channel)), {
      headers: { ...headers, "X-Demo-Mode": "1" },
    });
  }

  const client = new Anthropic();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const claudeStream = client.beta.messages.stream({
          model: MODEL,
          max_tokens: 16000,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: [
            {
              type: "text",
              text: planningSystemPrompt(category, channel),
              cache_control: { type: "ephemeral" },
            },
          ],
          messages,
        });

        for await (const event of claudeStream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }

        const final = await claudeStream.finalMessage();
        if (final.stop_reason === "refusal") {
          controller.enqueue(encoder.encode("\n\n(이 요청에는 답변할 수 없어요. 표현을 바꿔 다시 시도해 주세요.)"));
        } else if (final.stop_reason === "max_tokens") {
          controller.enqueue(encoder.encode("\n\n(답변이 길어 중간에 끊겼어요. \"계속\"이라고 입력해 주세요.)"));
        }
      } catch (err) {
        controller.enqueue(encoder.encode(`\n\n[오류] ${errorMessage(err)}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers });
}

function errorMessage(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Claude API 키가 올바르지 않습니다.";
  if (err instanceof Anthropic.RateLimitError) return "요청이 많아 잠시 후 다시 시도해 주세요.";
  if (err instanceof Anthropic.APIError) return `Claude API 오류 (${err.status ?? "연결"}): ${err.message}`;
  return "알 수 없는 오류가 발생했습니다.";
}
