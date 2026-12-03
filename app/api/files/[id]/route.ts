import { NextResponse } from "next/server";
import { getFile, imagePath, putFile, storageDriver, validId } from "@/lib/store";

export const runtime = "nodejs";

// 이미지 파일 저장·읽기 (비공개 저장소라 로그인한 사용자만 이 경로로 읽을 수 있음)

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"];
const MAX_BYTES = 4 * 1024 * 1024;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!validId(id) || storageDriver() === "none") return new NextResponse(null, { status: 404 });
  const file = await getFile(imagePath(id));
  if (!file) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      // 이미지 ID마다 내용이 바뀌지 않으므로 브라우저에 오래 둡니다 (공유 캐시는 금지)
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!validId(id)) return NextResponse.json({ error: "잘못된 이미지 ID입니다." }, { status: 400 });
  if (storageDriver() === "none") return NextResponse.json({ error: "서버 저장소가 연결되어 있지 않습니다." }, { status: 503 });
  const type = req.headers.get("content-type")?.split(";")[0] ?? "";
  if (!TYPES.includes(type)) return NextResponse.json({ error: "지원하지 않는 이미지 형식이에요." }, { status: 415 });
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > MAX_BYTES) return NextResponse.json({ error: "이미지 크기가 올바르지 않아요." }, { status: 413 });
  try {
    await putFile(imagePath(id), data, type);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "이미지를 저장하지 못했어요." }, { status: 500 });
  }
}
