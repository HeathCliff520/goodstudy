import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createAccessToken,
  isAccessLockEnabled,
  verifyAccessToken,
} from "@/lib/auth-lock";

export async function GET(request: NextRequest) {
  const enabled = isAccessLockEnabled();
  const cookieToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return NextResponse.json({
    lockEnabled: enabled,
    unlocked: verifyAccessToken(cookieToken),
  });
}

export async function POST(request: NextRequest) {
  const secret = process.env.PERSONAL_ACCESS_KEY?.trim();
  if (!secret) {
    return NextResponse.json({ ok: true, lockEnabled: false });
  }

  const body = (await request.json().catch(() => ({}))) as { password?: string };
  if (body.password !== secret) {
    return NextResponse.json({ error: "访问密码错误" }, { status: 401 });
  }

  const token = createAccessToken(secret);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(AUTH_COOKIE_NAME);
  return response;
}
