import { createHmac, timingSafeEqual } from "crypto";

export const AUTH_COOKIE_NAME = "goodstudy_auth";

export function isAccessLockEnabled(): boolean {
  return Boolean(process.env.PERSONAL_ACCESS_KEY?.trim());
}

export function createAccessToken(secret: string): string {
  return createHmac("sha256", secret).update("goodstudy-owner-session").digest("hex");
}

export function verifyAccessToken(token: string | undefined): boolean {
  const secret = process.env.PERSONAL_ACCESS_KEY?.trim();
  if (!secret) return true;
  if (!token) return false;

  const expected = createAccessToken(secret);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
