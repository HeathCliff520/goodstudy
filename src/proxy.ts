import { type NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  isAccessLockEnabled,
  verifyAccessToken,
} from "@/lib/auth-lock";

export function proxy(request: NextRequest) {
  if (!isAccessLockEnabled()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (
    pathname === "/unlock" ||
    pathname === "/api/auth/lock" ||
    pathname === "/api/health"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (verifyAccessToken(token)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "未解锁访问权限" }, { status: 401 });
  }

  const unlockUrl = new URL("/unlock", request.url);
  return NextResponse.redirect(unlockUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
