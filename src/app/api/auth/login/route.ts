import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  fail,
  ok,
  setSessionCookie,
  verifyPassword,
  verifySameOrigin,
} from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";
import type { SafeUser, UserRole } from "@/types";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const rawEmail =
    typeof (body as Record<string, unknown>)?.email === "string"
      ? ((body as Record<string, unknown>).email as string).trim().toLowerCase()
      : "";
  const rawPassword =
    typeof (body as Record<string, unknown>)?.password === "string"
      ? ((body as Record<string, unknown>).password as string)
      : "";

  if (!rawEmail || !rawPassword) {
    return fail("VALIDATION_ERROR", "Vui lòng nhập đầy đủ email và mật khẩu.", 400);
  }

  const rateLimitKey = `${getClientIp(req)}:${rawEmail}`;
  const limitStatus = checkLoginRateLimit(rateLimitKey);
  if (!limitStatus.allowed) {
    return fail(
      "TOO_MANY_REQUESTS",
      `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${limitStatus.retryAfterSeconds} giây.`,
      429,
      { "Retry-After": String(limitStatus.retryAfterSeconds) }
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: rawEmail },
  });

  if (!user) {
    recordLoginFailure(rateLimitKey);
    return fail("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.", 401);
  }

  const isValid = await verifyPassword(rawPassword, user.passwordHash);
  if (!isValid) {
    recordLoginFailure(rateLimitKey);
    return fail("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.", 401);
  }

  clearLoginFailures(rateLimitKey);

  const safeUser: SafeUser = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role as UserRole,
  };

  await setSessionCookie(safeUser, req);
  return ok(safeUser, 200);
}
