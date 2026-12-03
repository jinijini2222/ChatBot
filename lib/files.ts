// 브라우저 전용: 첨부 파일을 서버로 보내기 전에 줄이고 base64로 바꿉니다.
// Vercel 함수 요청 한도(약 4.5MB)를 넘지 않도록 크기를 제한합니다.

import type { ContextKind } from "./schemas";

export const MAX_DOC_BYTES = 3 * 1024 * 1024;

export function kindOf(file: File): ContextKind | null {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".xlsx") || name.endsWith(".csv")) return "sheet";
  return null;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("이미지를 읽지 못했습니다."));
    };
    img.src = url;
  });
}

function draw(img: HTMLImageElement, maxEdge: number, quality: number): string {
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** 긴 변 1568px JPEG(분석·참조용) + 160px 썸네일 */
export async function prepareImage(file: File): Promise<{ data: string; dataUrl: string; mediaType: string; thumb: string }> {
  const img = await loadImage(file);
  const full = draw(img, 1568, 0.85);
  return { data: full.split(",")[1], dataUrl: full, mediaType: "image/jpeg", thumb: draw(img, 160, 0.7) };
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("파일을 읽지 못했습니다."));
    reader.readAsDataURL(file);
  });
}

/** 데이터 URL(이미지·SVG) → 긴 변 maxEdge px JPEG base64 (검수용 축소본) */
export async function shrinkDataUrl(dataUrl: string, maxEdge = 640): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("이미지를 읽지 못했습니다."));
    el.src = dataUrl;
  });
  return draw(img, maxEdge, 0.75).split(",")[1];
}
