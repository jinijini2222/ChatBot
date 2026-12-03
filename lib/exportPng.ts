"use client";

// 미리보기 DOM을 PNG로 저장합니다 (브라우저에서 처리 — 서버 비용 없음).

import { toBlob } from "html-to-image";

let fontCss: Promise<string> | null = null;

/** Pretendard를 data URL로 한 번만 읽어 PNG 안에 넣습니다 */
export function fontEmbedCSS(): Promise<string> {
  fontCss ??= fetch("/fonts/PretendardVariable.woff2")
    .then((r) => {
      if (!r.ok) throw new Error("font");
      return r.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              `@font-face{font-family:"Pretendard Variable";font-weight:45 920;font-style:normal;src:url(${reader.result}) format("woff2");}`,
            );
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => {
      fontCss = null;
      return "";
    });
  return fontCss;
}

/** 브라우저 캔버스 한도 (세로 픽셀) */
export const MAX_CANVAS_EDGE = 32000;

export async function nodeToPng(node: HTMLElement, pixelRatio: number): Promise<Blob> {
  const width = node.offsetWidth;
  const height = node.offsetHeight;
  if (height * pixelRatio > MAX_CANVAS_EDGE) {
    throw new Error(`이미지가 너무 길어요 (${Math.round(height * pixelRatio)}px). 섹션별로 저장하거나 1배로 저장해 주세요.`);
  }
  const blob = await toBlob(node, {
    pixelRatio,
    width,
    height,
    fontEmbedCSS: await fontEmbedCSS(),
    style: { transform: "none", margin: "0" },
    // 16384px가 넘어도 줄이지 않음 (2배 저장 시 실제 크기 유지)
    skipAutoScale: true,
  });
  if (!blob) throw new Error("PNG를 만들지 못했어요.");
  return blob;
}

export function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "상세페이지";
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 여러 PNG를 zip 하나로 묶어 내려받습니다 */
export async function downloadZip(files: { name: string; blob: Blob }[], filename: string) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.blob);
  download(await zip.generateAsync({ type: "blob" }), filename);
}
