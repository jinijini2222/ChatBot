import "server-only";
import { createSign } from "node:crypto";
import { CHANNELS } from "./presets";
import { PERF_HEADER, STATUS_HEADER, cellText, conversion, label, kst, statusRow, type PerformanceEntry } from "./sheetRows";
import type { ProjectMeta } from "./store";

export { statusChanged, type PerformanceEntry } from "./sheetRows";

// ⑥ 오케스트레이션: 구글 시트에 작업 현황과 성과를 기록합니다.
// - 서비스 계정(JSON 키)으로 Sheets API v4를 직접 호출 (추가 라이브러리 없음)
// - GOOGLE_SHEET_ID + GOOGLE_SERVICE_ACCOUNT_KEY 가 있을 때만 켜짐
// - 시트 기록이 실패해도 작업 저장은 그대로 성공합니다 (로그만 남김)

export const STATUS_SHEET = "작업현황";
export const PERF_SHEET = "성과기록";

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export function sheetsConfig(): { sheetId: string; account: ServiceAccount } | null {
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim();
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim();
  if (!sheetId || !raw) return null;
  try {
    // JSON 그대로 또는 base64로 넣어도 됨
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const account = JSON.parse(json) as ServiceAccount;
    if (!account.client_email || !account.private_key) return null;
    return { sheetId, account: { ...account, private_key: account.private_key.replace(/\\n/g, "\n") } };
  } catch {
    return null;
  }
}

export const sheetsEnabled = () => sheetsConfig() !== null;
export const sheetUrl = () => {
  const id = process.env.GOOGLE_SHEET_ID?.trim();
  return id ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit` : null;
};

const API = () => (process.env.GOOGLE_API_BASE || "https://sheets.googleapis.com").replace(/\/$/, "");
const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

let token: { value: string; expires: number } | null = null;

async function accessToken(account: ServiceAccount): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const aud = account.token_uri || "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({ iss: account.client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud, iat: now, exp: now + 3600 }),
  )}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key);
  const res = await fetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }),
  });
  if (!res.ok) throw new Error(`구글 인증 실패 (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  token = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const cfg = sheetsConfig();
  if (!cfg) throw new Error("구글 시트가 설정되지 않았습니다.");
  const res = await fetch(`${API()}/v4/spreadsheets/${encodeURIComponent(cfg.sheetId)}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${await accessToken(cfg.account)}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    if (res.status === 401) token = null;
    const hint = res.status === 403 ? " — 시트를 서비스 계정 이메일과 '편집자'로 공유했는지 확인하세요" : "";
    throw new Error(`구글 시트 오류 (${res.status})${hint}`);
  }
  return (await res.json()) as T;
}

const range = (sheet: string, a1: string) => encodeURIComponent(`'${sheet}'!${a1}`);

/** 시트 탭이 없으면 만들고 머리글을 넣습니다 (서버가 켜져 있는 동안 한 번만) */
let ensured: Promise<void> | null = null;
function ensureSheets(): Promise<void> {
  ensured ??= (async () => {
    const info = await call<{ sheets?: { properties: { title: string } }[] }>("?fields=sheets.properties.title");
    const titles = new Set(info.sheets?.map((s) => s.properties.title));
    const missing = [
      [STATUS_SHEET, STATUS_HEADER],
      [PERF_SHEET, PERF_HEADER],
    ].filter(([title]) => !titles.has(title as string)) as [string, string[]][];
    if (missing.length) {
      await call(":batchUpdate", {
        method: "POST",
        body: {
          requests: missing.map(([title]) => ({
            addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
          })),
        },
      });
      for (const [title, header] of missing) {
        await call(`/values/${range(title, "A1")}?valueInputOption=RAW`, { method: "PUT", body: { values: [header] } });
      }
    }
  })().catch((err) => {
    ensured = null;
    throw err;
  });
  return ensured;
}

/** 작업현황 탭에 작업 한 줄을 넣거나 고칩니다 (작업 ID로 찾음) */
export async function upsertStatus(meta: ProjectMeta, appOrigin: string): Promise<void> {
  await ensureSheets();
  const col = await call<{ values?: string[][] }>(`/values/${range(STATUS_SHEET, "A:A")}`);
  const index = (col.values ?? []).findIndex((r) => r[0] === meta.id);
  const row = statusRow(meta, appOrigin);
  if (index > 0) {
    const n = index + 1;
    await call(`/values/${range(STATUS_SHEET, `A${n}:N${n}`)}?valueInputOption=USER_ENTERED`, { method: "PUT", body: { values: [row] } });
  } else {
    await call(`/values/${range(STATUS_SHEET, "A:N")}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
      method: "POST",
      body: { values: [row] },
    });
  }
}

export async function appendPerformance(meta: Pick<ProjectMeta, "id" | "title" | "channelId">, entry: PerformanceEntry): Promise<void> {
  await ensureSheets();
  const row = [
    entry.date,
    meta.id,
    cellText(meta.title),
    label(CHANNELS, meta.channelId),
    cellText(entry.period),
    entry.views ?? "",
    entry.orders ?? "",
    conversion(entry) ?? "",
    entry.revenue ?? "",
    kst(entry.createdAt),
  ];
  await call(`/values/${range(PERF_SHEET, "A:J")}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: { values: [row] },
  });
}

/** 테스트용: 캐시 초기화 */
export function resetSheetsCache() {
  token = null;
  ensured = null;
}
