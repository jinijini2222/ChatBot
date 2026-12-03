"use client";

// 미리보기와 같은 레이아웃 트리로 포토샵(PSD) 파일을 만듭니다 (브라우저에서 처리).
// - 섹션마다 그룹(폴더), 그 안에 배경 · 글자 · 이미지 레이어
// - 글자는 포토샵에서 고칠 수 있는 텍스트 레이어 (처음 열 때 "업데이트"를 누르면 포토샵이 다시 그림)
// - 레이어마다 미리보기와 똑같이 그린 픽셀도 함께 넣어, 업데이트 전에도 같은 모습으로 보임

import { toCanvas } from "html-to-image";
import type { Layer, Psd } from "ag-psd";
import type { DesignNode, FrameNode, ImageNode, TextNode } from "./design";
import { fontEmbedCSS } from "./exportPng";

/** PSD 한 변 최대 픽셀 (넘으면 PSB가 필요) */
export const MAX_PSD_EDGE = 30000;

/** Pretendard 정적 폰트의 포스트스크립트 이름 (포토샵이 찾는 이름) */
export function psdFontName(weight: number): string {
  if (weight >= 850) return "Pretendard-Black";
  if (weight >= 750) return "Pretendard-ExtraBold";
  if (weight >= 650) return "Pretendard-Bold";
  if (weight >= 550) return "Pretendard-SemiBold";
  if (weight >= 450) return "Pretendard-Medium";
  if (weight >= 350) return "Pretendard-Regular";
  return "Pretendard-Light";
}

/** CSS 색 → {r,g,b,a(0~1)} */
function parseColor(color: string): { r: number; g: number; b: number; a: number } {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  const v = String(ctx.fillStyle);
  if (v.startsWith("#")) {
    const n = parseInt(v.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  const [r, g, b, a = "1"] = (m?.[1] ?? "0,0,0").split(",").map((x) => x.trim());
  return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, Math.min(r, w / 2, h / 2));
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 읽지 못했어요."));
    img.src = src;
  });
}

interface Ctx {
  ratio: number;
  /** 미리보기 화면 축소 배율 (getBoundingClientRect ÷ 실제 크기) */
  scale: number;
  origin: { x: number; y: number };
  /** 페이지 전체 모습 */
  composite: HTMLCanvasElement;
  /** 글자만 그린 페이지 (배경·이미지 투명) */
  textOnly: HTMLCanvasElement;
}

function boxOf(el: Element, c: Ctx): Box {
  const r = el.getBoundingClientRect();
  return {
    x: Math.round(((r.left - c.origin.x) / c.scale) * c.ratio),
    y: Math.round(((r.top - c.origin.y) / c.scale) * c.ratio),
    w: Math.round((r.width / c.scale) * c.ratio),
    h: Math.round((r.height / c.scale) * c.ratio),
  };
}

const at = (b: Box, canvas: HTMLCanvasElement): Pick<Layer, "left" | "top" | "canvas"> => ({ left: b.x, top: b.y, canvas });

/** 미리 그려 둔 페이지에서 한 영역을 잘라 레이어 픽셀로 */
function crop(source: HTMLCanvasElement, b: Box, radius = 0): HTMLCanvasElement {
  const canvas = canvasOf(b.w, b.h);
  const ctx = canvas.getContext("2d")!;
  if (radius) {
    roundRect(ctx, b.w, b.h, radius);
    ctx.clip();
  }
  ctx.drawImage(source, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  return canvas;
}

function textLayer(node: TextNode, el: HTMLElement, c: Ctx): Layer | null {
  if (!node.text.trim()) return null;
  const b = boxOf(el, c);
  const color = parseColor(node.color);
  const size = node.size * c.ratio;
  return {
    name: node.name,
    ...at(b, crop(c.textOnly, b)),
    text: {
      text: node.text.replace(/\r?\n/g, "\r"),
      transform: [1, 0, 0, 1, b.x, b.y],
      antiAlias: "smooth",
      shapeType: "box",
      // 포토샵 글자 엔진은 줄 바꿈이 조금 다를 수 있어 아래로 여유를 둡니다
      boxBounds: [0, 0, b.w + 2 * c.ratio, b.h + size],
      style: {
        font: { name: psdFontName(node.weight) },
        fontSize: size,
        autoLeading: false,
        leading: Math.round(size * node.lineHeight),
        tracking: Math.round(node.letterSpacing * 1000),
        fillColor: { r: color.r, g: color.g, b: color.b },
      },
      paragraphStyle: { justification: node.align === "center" ? "center" : "left" },
    },
    opacity: color.a * (node.opacity ?? 1),
  };
}

async function imageLayer(node: ImageNode, el: HTMLElement, c: Ctx): Promise<Layer> {
  const b = boxOf(el, c);
  const img = el.querySelector("img");
  if (img?.src) {
    const canvas = canvasOf(b.w, b.h);
    const ctx = canvas.getContext("2d")!;
    roundRect(ctx, b.w, b.h, node.radius * c.ratio);
    ctx.clip();
    ctx.drawImage(await loadImg(img.src), 0, 0, b.w, b.h);
    return { name: node.name, ...at(b, canvas) };
  }
  // 이미지가 없는 자리표시는 보이는 모습 그대로
  return { name: `${node.name} (자리표시)`, ...at(b, crop(c.composite, b, node.radius * c.ratio)) };
}

function fillLayer(frame: FrameNode, b: Box, c: Ctx): Layer[] {
  const layers: Layer[] = [];
  if (frame.fill) {
    const canvas = canvasOf(b.w, b.h);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = frame.fill;
    if (frame.radius) {
      roundRect(ctx, b.w, b.h, frame.radius * c.ratio);
      ctx.fill();
    } else ctx.fillRect(0, 0, b.w, b.h);
    layers.push({ name: "배경", ...at(b, canvas) });
  }
  if (frame.topLine) {
    const line = canvasOf(b.w, Math.max(1, c.ratio));
    const ctx = line.getContext("2d")!;
    ctx.fillStyle = frame.topLine;
    ctx.fillRect(0, 0, line.width, line.height);
    layers.push({ name: "구분선", ...at({ ...b, h: line.height }, line) });
  }
  return layers;
}

/** 트리와 DOM을 나란히 따라가며 레이어를 만듭니다 (아래 레이어가 배열 앞쪽) */
async function frameLayers(frame: FrameNode, el: HTMLElement, c: Ctx, onProgress: () => void): Promise<Layer[]> {
  const b = boxOf(el, c);
  const layers: Layer[] = fillLayer(frame, b, c);
  const els = Array.from(el.children) as HTMLElement[];
  for (let i = 0; i < frame.children.length; i++) {
    const node: DesignNode = frame.children[i];
    const childEl = els[i];
    if (!childEl) continue;
    if (node.type === "text") {
      const l = textLayer(node, childEl, c);
      if (l) layers.push(l);
    } else if (node.type === "image") {
      layers.push(await imageLayer(node, childEl, c));
    } else {
      const inner = await frameLayers(node, childEl, c, onProgress);
      // 레이어 하나뿐인 틀은 폴더 없이 펼칩니다
      if (inner.length === 1 && !inner[0].children) layers.push({ ...inner[0], name: inner[0].name === "배경" ? node.name : inner[0].name });
      else if (inner.length) layers.push({ name: node.name, opened: false, children: inner });
    }
    onProgress();
  }
  return layers;
}

/**
 * 글자만 보이게 잠깐 바꿔 그립니다: 배경·테두리·이미지는 투명, 글자는 불투명한 원래 색.
 * (투명도는 레이어 불투명도로 따로 줍니다)
 */
async function withTextOnly<T>(page: HTMLElement, fn: () => Promise<T>): Promise<T> {
  const saved: [HTMLElement, string][] = [];
  const set = (el: HTMLElement, css: Partial<CSSStyleDeclaration>) => {
    saved.push([el, el.getAttribute("style") ?? ""]);
    Object.assign(el.style, css);
  };
  for (const el of Array.from(page.querySelectorAll<HTMLElement>("*"))) {
    if (el.tagName === "P") {
      const { r, g, b } = parseColor(getComputedStyle(el).color);
      set(el, { opacity: "1", color: `rgb(${r}, ${g}, ${b})`, background: "transparent", outline: "none" });
    } else if (el.tagName === "IMG") {
      set(el, { visibility: "hidden" });
    } else {
      // 자리표시 안내 글자는 글자 레이어가 아니므로 함께 숨깁니다
      set(el, { background: "transparent", borderColor: "transparent", color: "transparent" });
    }
  }
  try {
    return await fn();
  } finally {
    for (const [el, style] of saved.reverse()) el.setAttribute("style", style);
  }
}

export interface PsdMeta {
  productName: string;
  template: string;
  width: number;
}

/**
 * 미리보기 DOM([data-detail-page])과 같은 트리로 PSD를 만듭니다.
 * page의 첫 자식이 트리의 root여야 합니다 (DetailPage 렌더러).
 */
export async function buildPsd(
  page: HTMLElement,
  root: FrameNode,
  ratio: number,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const rootEl = page.firstElementChild as HTMLElement | null;
  if (!rootEl) throw new Error("미리보기를 찾지 못했어요.");
  const rect = page.getBoundingClientRect();
  const scale = rect.width / page.offsetWidth || 1;
  const width = Math.round(page.offsetWidth * ratio);
  const height = Math.round(page.offsetHeight * ratio);
  if (height > MAX_PSD_EDGE) {
    throw new Error(`PSD가 너무 길어요 (${height}px). 1배로 저장해 주세요.`);
  }
  const fontCss = await fontEmbedCSS();
  const render = () =>
    toCanvas(page, {
      pixelRatio: ratio,
      width: page.offsetWidth,
      height: page.offsetHeight,
      fontEmbedCSS: fontCss,
      style: { transform: "none", margin: "0" },
    // 16384px가 넘어도 줄이지 않음 (2배 저장 시 실제 크기 유지)
    skipAutoScale: true,
    });
  const { writePsd } = await import("ag-psd");
  const composite = await render();
  const textOnly = await withTextOnly(page, render);
  const c: Ctx = { ratio, scale, origin: { x: rect.left, y: rect.top }, composite, textOnly };

  const count = (n: DesignNode): number => (n.type === "frame" ? n.children.reduce((s, x) => s + 1 + count(x), 0) : 0);
  const total = count(root);
  let done = 0;
  const tick = () => onProgress?.(++done, total);

  // 섹션(루트의 자식)은 항상 폴더로
  const rootBox = boxOf(rootEl, c);
  const children: Layer[] = fillLayer(root, rootBox, c);
  const els = Array.from(rootEl.children) as HTMLElement[];
  for (let i = 0; i < root.children.length; i++) {
    const node = root.children[i];
    const el = els[i];
    if (!el) continue;
    if (node.type === "frame") {
      children.push({ name: node.exportName ?? node.name, opened: i === 0, children: await frameLayers(node, el, c, tick) });
    } else if (node.type === "text") {
      const l = textLayer(node, el, c);
      if (l) children.push(l);
    } else children.push(await imageLayer(node, el, c));
    tick();
  }

  const psd: Psd = { width, height, canvas: composite, children };
  const buffer = writePsd(psd, { generateThumbnail: true, invalidateTextLayers: true });
  return new Blob([buffer], { type: "image/vnd.adobe.photoshop" });
}
