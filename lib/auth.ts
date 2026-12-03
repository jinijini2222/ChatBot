// 비밀번호 로그인: 비밀번호에서 만든 해시를 httpOnly 쿠키로 보관합니다.
// Web Crypto만 사용하므로 proxy와 route handler 어디서나 동작합니다.

export const SESSION_COOKIE = "dp_session";

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`detail-page-chatbot:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const password = process.env.APP_PASSWORD;
  if (!password) return true;
  if (!token) return false;
  return token === (await sessionToken(password));
}
