// 테스트용 가짜 구글 인증 + Sheets API v4 (필요한 부분만).
// 서비스 계정 JWT 서명을 실제 공개키로 확인하고, 시트 내용을 메모리에 들고 있습니다.
import { createServer } from "node:http";
import { createVerify } from "node:crypto";

const PORT = Number(process.env.MOCK_GOOGLE_PORT || 3202);
const PUBLIC_KEY = Buffer.from(process.env.MOCK_GOOGLE_PUBLIC_KEY_B64 || "", "base64").toString("utf8");
const TOKEN = "mock-access-token";
const sheets = new Map(); // title -> rows[][]
const log = [];

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const read = (req) => new Promise((r) => {
  let d = "";
  req.on("data", (c) => (d += c));
  req.on("end", () => r(d));
});

function verifyJwt(jwt) {
  const [h, p, sig] = jwt.split(".");
  const ok = createVerify("RSA-SHA256").update(`${h}.${p}`).verify(PUBLIC_KEY, Buffer.from(sig, "base64url"));
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
  return ok && claims.scope === "https://www.googleapis.com/auth/spreadsheets" && claims.exp > Date.now() / 1000;
}

/** "'시트'!A5:N5" → { title, row(0부터) | null } */
function parseRange(a1) {
  const m = a1.match(/^'(.+)'!([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/);
  if (!m) throw new Error(`bad range ${a1}`);
  return { title: m[1], row: m[3] ? Number(m[3]) - 1 : null };
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const body = await read(req);
  log.push({ method: req.method, path: decodeURIComponent(url.pathname) });

  if (url.pathname === "/__state") return json(res, 200, { sheets: Object.fromEntries(sheets), log });
  if (url.pathname === "/token" && req.method === "POST") {
    const form = new URLSearchParams(body);
    if (form.get("grant_type") !== "urn:ietf:params:oauth:grant-type:jwt-bearer" || !verifyJwt(form.get("assertion") || "")) {
      return json(res, 400, { error: "invalid_grant" });
    }
    return json(res, 200, { access_token: TOKEN, expires_in: 3600 });
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { error: "unauthorized" });

  const m = url.pathname.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/);
  if (!m) return json(res, 404, {});
  const rest = decodeURIComponent(m[2]);
  const data = body ? JSON.parse(body) : {};

  if (rest === "" && req.method === "GET") {
    return json(res, 200, { sheets: [...sheets.keys()].map((title) => ({ properties: { title } })) });
  }
  if (rest === ":batchUpdate") {
    for (const r of data.requests) sheets.set(r.addSheet.properties.title, []);
    return json(res, 200, {});
  }
  const v = rest.match(/^\/values\/(.+?)(:append)?$/);
  if (v) {
    const { title, row } = parseRange(v[1]);
    if (!sheets.has(title)) return json(res, 400, { error: `no sheet ${title}` });
    const rows = sheets.get(title);
    if (req.method === "GET") return json(res, 200, { values: rows.map((r) => [r[0]]) });
    if (v[2]) rows.push(...data.values);
    else data.values.forEach((r, i) => (rows[(row ?? 0) + i] = r));
    return json(res, 200, {});
  }
  json(res, 404, {});
}).listen(PORT, () => console.log(`mock google on ${PORT}`));
