import ExcelJS from "exceljs";

const MAX_TEXT = 15000;

/** 엑셀(xlsx)·CSV를 Claude가 읽기 쉬운 표 텍스트로 변환 */
export async function sheetToText(base64: string, name: string): Promise<string> {
  const buf = Buffer.from(base64, "base64");
  if (name.toLowerCase().endsWith(".csv")) {
    return buf.toString("utf8").slice(0, MAX_TEXT);
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const out: string[] = [];
  wb.eachSheet((sheet) => {
    out.push(`## 시트: ${sheet.name}`);
    sheet.eachRow((row) => {
      const values = (row.values as unknown[])
        .slice(1)
        .map((v) => cellText(v))
        .filter((v) => v !== "");
      if (values.length) out.push(values.join(" | "));
    });
  });
  return out.join("\n").slice(0, MAX_TEXT);
}

function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return cellText(o.result);
    if ("text" in o) return String(o.text);
    if ("richText" in o && Array.isArray(o.richText)) return o.richText.map((r: { text: string }) => r.text).join("");
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

/** 내부망·로컬 주소는 가져오지 않습니다 */
function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "0.0.0.0" || h === "[::1]") return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export interface PageText {
  title: string;
  description: string;
  text: string;
}

/** 참고 URL을 가져와 본문 텍스트만 추출 */
export async function fetchPageText(rawUrl: string): Promise<PageText> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("올바른 URL이 아닙니다.");
  }
  if (!/^https?:$/.test(url.protocol) || isPrivateHost(url.hostname)) {
    throw new Error("이 주소는 가져올 수 없습니다.");
  }

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; DetailPageBot/1.0)",
      "Accept-Language": "ko-KR,ko;q=0.9",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  }).catch((err: unknown) => {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    throw new Error(timeout ? "페이지 응답이 너무 느려요. 잠시 후 다시 시도해 주세요." : "페이지에 연결하지 못했어요. 주소를 확인해 주세요.");
  });
  if (!res.ok) throw new Error(`페이지를 가져오지 못했습니다 (HTTP ${res.status}).`);
  const html = (await res.text()).slice(0, 2_000_000);

  const meta = (name: string) =>
    html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1] ?? "";
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? meta("og:title")).trim();
  const description = decode(meta("description") || meta("og:description")).trim();

  const text = decode(
    html
      .replace(/<(head|script|style|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, MAX_TEXT);

  return { title, description, text };
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
