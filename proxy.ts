import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

// 로그인하지 않은 요청은 /login으로 보냅니다 (APP_PASSWORD가 설정된 경우만).
export default async function proxy(request: NextRequest) {
  const ok = await isValidSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  // 시트의 "열기" 링크처럼 작업을 여는 주소는 로그인 뒤 그대로 돌아가도록
  const project = request.nextUrl.searchParams.get("project");
  const page = request.nextUrl.pathname === "/promo" ? "/promo" : request.nextUrl.pathname === "/" ? "/" : "";
  if (page && project) url.searchParams.set("next", `${page}?project=${project}`);
  else if (page === "/promo") url.searchParams.set("next", "/promo");
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|api/login|_next/static|_next/image|favicon.ico|fonts/).*)"],
};
