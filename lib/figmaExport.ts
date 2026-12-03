"use client";

// 피그마 플러그인이 읽는 디자인 파일(.json)을 만듭니다.
// 레이아웃 트리에 이미지 데이터를 채워 넣은 것이 전부라, 피그마 결과가 미리보기와 같습니다.

import type { DesignNode, FrameNode } from "./design";
import { getImage } from "./imagedb";

export const FIGMA_FILE_KIND = "detail-page-chatbot";
export const FIGMA_FILE_VERSION = 1;

export interface FigmaImage {
  /** base64 JPEG (피그마는 PNG·JPEG·GIF만 받으므로 SVG 등은 변환) */
  data: string;
  width: number;
  height: number;
}

export type ExportNode =
  | (Exclude<DesignNode, FrameNode | { type: "image" }> & { edit?: undefined })
  | (Extract<DesignNode, { type: "image" }> & { image?: FigmaImage })
  | (Omit<FrameNode, "children"> & { children: ExportNode[] });

export interface FigmaFile {
  kind: typeof FIGMA_FILE_KIND;
  version: number;
  name: string;
  width: number;
  template: string;
  font: string;
  createdAt: string;
  root: ExportNode;
}

function toJpeg(dataUrl: string, maxEdge = 2048, keepAlpha = false): Promise<FigmaImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxEdge / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d")!;
      if (!keepAlpha) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = keepAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
      resolve({ data: data.split(",")[1], width: canvas.width, height: canvas.height });
    };
    img.onerror = () => reject(new Error("이미지를 읽지 못했어요."));
    img.src = dataUrl;
  });
}

async function withImages(node: DesignNode): Promise<ExportNode> {
  if (node.type === "frame") {
    const children: ExportNode[] = [];
    for (const child of node.children) children.push(await withImages(child));
    return { ...node, children };
  }
  if (node.type === "image") {
    const url = node.imageId ? await getImage(node.imageId).catch(() => undefined) : undefined;
    return { ...node, image: url ? await toJpeg(url, 2048, node.logo) : undefined };
  }
  const { edit: _edit, ...text } = node;
  return text as ExportNode;
}

export async function buildFigmaFile(root: FrameNode, meta: { name: string; width: number; template: string }): Promise<FigmaFile> {
  return {
    kind: FIGMA_FILE_KIND,
    version: FIGMA_FILE_VERSION,
    name: meta.name,
    width: meta.width,
    template: meta.template,
    font: "Pretendard",
    createdAt: new Date().toISOString(),
    root: await withImages(root),
  };
}
