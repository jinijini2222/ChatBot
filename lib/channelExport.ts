"use client";

// 채널 업로드용 이미지: 미리보기를 채널 규격(가로·장당 세로·용량)에 맞춰 JPG 여러 장으로 나눕니다.

import { toCanvas } from "html-to-image";
import { type Block, type ChannelSpec, planSlices } from "./channelSpecs";
import { fontEmbedCSS } from "./exportPng";

export interface ChannelExport {
  files: { name: string; blob: Blob; width: number; height: number }[];
  /** 용량을 끝내 맞추지 못한 파일 */
  oversize: string[];
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("JPG를 만들지 못했어요."))), "image/jpeg", quality),
  );
}

/** 용량 한도 안으로 들어올 때까지 화질을 조금씩 낮춤 */
async function fitJpeg(canvas: HTMLCanvasElement, maxBytes: number): Promise<{ blob: Blob; fits: boolean }> {
  let blob = await toJpeg(canvas, 0.92);
  for (const q of [0.85, 0.78, 0.7, 0.62, 0.55]) {
    if (blob.size <= maxBytes) break;
    blob = await toJpeg(canvas, q);
  }
  return { blob, fits: blob.size <= maxBytes };
}

export async function exportForChannel(
  page: HTMLElement,
  spec: ChannelSpec,
  baseName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ChannelExport> {
  const rect = page.getBoundingClientRect();
  const viewScale = rect.width / page.offsetWidth || 1;
  // 규격 가로가 미리보기 폭과 다르면(예: 848px) 그 폭에 맞춰 그림
  const ratio = spec.width / page.offsetWidth;
  const y = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: ((r.top - rect.top) / viewScale) * ratio, bottom: ((r.bottom - rect.top) / viewScale) * ratio };
  };

  // 글자·이미지 블록(자식이 없는 요소)과 섹션 경계
  const blocks: Block[] = Array.from(page.querySelectorAll("*"))
    // 글자·이미지(자식 없는 요소)와 둥근 상자(포인트 칩 등)는 가로지르지 않음
    .filter((el) => el.childElementCount === 0 || getComputedStyle(el).borderTopLeftRadius !== "0px")
    .map(y);
  const sectionTops = Array.from(page.querySelectorAll("[data-export-section]")).map((el) => y(el).top);

  const full = await toCanvas(page, {
    pixelRatio: ratio,
    width: page.offsetWidth,
    height: page.offsetHeight,
    backgroundColor: "#ffffff",
    fontEmbedCSS: await fontEmbedCSS(),
    style: { transform: "none", margin: "0" },
    skipAutoScale: true,
  });

  const slices = planSlices(full.height, spec.maxHeight, sectionTops, blocks);
  const maxBytes = spec.maxMB * 1024 * 1024;
  const files: ChannelExport["files"] = [];
  const oversize: string[] = [];
  for (let i = 0; i < slices.length; i++) {
    const [top, bottom] = slices[i];
    const canvas = document.createElement("canvas");
    canvas.width = full.width;
    canvas.height = bottom - top;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(full, 0, top, full.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const { blob, fits } = await fitJpeg(canvas, maxBytes);
    const name = `${baseName}_${String(i + 1).padStart(2, "0")}.jpg`;
    if (!fits) oversize.push(name);
    files.push({ name, blob, width: canvas.width, height: canvas.height });
    onProgress?.(i + 1, slices.length);
  }
  return { files, oversize };
}

/** zip 안에 넣는 안내 파일 */
export function uploadGuide(channelLabel: string, spec: ChannelSpec, result: ChannelExport): string {
  const lines = [
    `${channelLabel} 상세페이지 업로드용 이미지`,
    `규격: 가로 ${spec.width}px · 장당 세로 ${spec.maxHeight}px 이하 · 장당 ${spec.maxMB}MB 이하 · JPG`,
    "",
    "아래 순서대로 위에서부터 올려 주세요. (이미지 사이 여백 없이)",
    ...result.files.map((f, i) => `${i + 1}. ${f.name}  (${f.width}×${f.height}px, ${(f.blob.size / 1024).toFixed(0)}KB)`),
  ];
  if (result.oversize.length) {
    lines.push("", `⚠ 용량 한도를 넘는 파일: ${result.oversize.join(", ")} — 장당 세로를 줄여 다시 받아 주세요.`);
  }
  lines.push("", "규격은 판매자센터 공지에 따라 바뀔 수 있어요. 업로드가 거절되면 챗봇 미리보기에서 규격을 고쳐 다시 받으세요.");
  return lines.join("\r\n");
}
