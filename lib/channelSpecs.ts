import type { ChannelId } from "./presets";

// 채널별 상세페이지 업로드 규격과 긴 페이지 나누기.
//
// 공개 자료마다 수치가 달라(2026-12 확인), 어느 기준으로도 문제가 없도록 보수적으로 잡은 기본값입니다.
// 판매자센터 공지가 바뀌면 화면에서 바로 고칠 수 있고, 아래 기본값도 여기서 고치면 됩니다.
// - 스마트스토어: 가로 860(848 안내도 있음) · 장당 세로 5,000px 이하 권장 · 장당 20MB
// - 쿠팡: 가로 780 · 장당 세로 3,000~5,000px · 장당 5~10MB · GIF 불가
// - 지마켓·옥션: 가로 860 · 장당 세로 약 4,000px / 11번가: 가로 831~860 · 장당 1MB
export interface ChannelSpec {
  /** 업로드 이미지 가로 (px) — 미리보기 폭과 같음 */
  width: number;
  /** 한 장 최대 세로 (px) */
  maxHeight: number;
  /** 한 장 최대 용량 (MB) */
  maxMB: number;
  /** 근거 메모 (화면 표시용) */
  note: string;
}

export const CHANNEL_SPECS: Record<ChannelId, ChannelSpec> = {
  smartstore: { width: 860, maxHeight: 3000, maxMB: 10, note: "공식 장당 20MB · 세로 5,000px 이하 권장보다 여유 있게" },
  coupang: { width: 780, maxHeight: 3000, maxMB: 5, note: "출처마다 세로 3,000~5,000px · 용량 5~10MB라 작은 쪽 기준" },
  ownmall: { width: 860, maxHeight: 3000, maxMB: 5, note: "자사몰 솔루션 기준에 맞게 고쳐 쓰세요" },
  openmarket: { width: 860, maxHeight: 2000, maxMB: 1, note: "11번가 장당 1MB 기준 (지마켓·옥션도 통과)" },
};

export interface Block {
  top: number;
  bottom: number;
}

/**
 * 긴 페이지를 자를 위치(세로 px)를 정합니다. 반환값은 각 조각의 [시작, 끝].
 * 1) 섹션 경계에서 자르기 (조각이 너무 짧아지지 않을 때)
 * 2) 섹션이 너무 길면 글자·이미지를 가로지르지 않는 빈 곳에서
 * 3) 그런 곳이 없으면 최대 높이에서 그냥 자름
 */
export function planSlices(total: number, maxHeight: number, sectionTops: number[], blocks: Block[]): [number, number][] {
  const max = Math.max(200, Math.floor(maxHeight));
  const breaks = Array.from(new Set(sectionTops.map(Math.round))).sort((a, b) => a - b);
  const safe = (y: number) => !blocks.some((b) => b.top < y && y < b.bottom);
  const slices: [number, number][] = [];
  let start = 0;
  while (total - start > max) {
    const limit = start + max;
    const sectionCut = breaks.filter((y) => y >= start + max * 0.5 && y <= limit).pop();
    let cut = sectionCut;
    if (cut === undefined) {
      // 빈 곳 후보: 각 블록의 위·아래 바로 바깥, 그리고 최대 높이 지점
      const candidates = [limit, ...blocks.flatMap((b) => [Math.floor(b.top), Math.ceil(b.bottom)])]
        .filter((y) => y > start + max * 0.3 && y <= limit && safe(y))
        .sort((a, b) => b - a);
      cut = candidates[0] ?? breaks.filter((y) => y > start && y <= limit).pop() ?? limit;
    }
    slices.push([start, cut]);
    start = cut;
  }
  slices.push([start, total]);
  return slices;
}

/** JPEG 머리말에서 가로·세로 (SOF 마커) */
export function jpegSize(buf: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: (buf[i + 5] << 8) | buf[i + 6], width: (buf[i + 7] << 8) | buf[i + 8] };
    }
    i += 2 + len;
  }
  return null;
}
