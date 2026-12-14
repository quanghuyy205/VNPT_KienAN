import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { SafeUser, UserRole } from "@/types";

export const SESSION_COOKIE_NAME = "vnpt_session";
const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 ngày

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "Biến môi trường SESSION_SECRET chưa được cấu hình hoặc ngắn hơn 32 ký tự."
    );
  }
  return new TextEncoder().encode(secret);
}

function getSessionTtlSeconds(): number {
  const raw = Number(process.env.SESSION_TTL_SECONDS);
  if (Number.isInteger(raw) && raw >= 60 && raw <= 60 * 60 * 24 * 30) {
    return raw;
  }
  return DEFAULT_SESSION_TTL_SECONDS;
}

export function shouldUseSecureCookie(req?: NextRequest): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (req) {
    const forwardedProto = req.headers.get("x-forwarded-proto");
    if (forwardedProto?.split(",")[0]?.trim().toLowerCase() === "https") {
      return true;
    }
    if (req.nextUrl.protocol === "https:") {
      return true;
    }
  }
  return false;
}

/**
 * Kiểm tra tiêu đề Origin đối với các yêu cầu ghi dữ liệu (POST/PATCH/PUT/DELETE)
 * nhằm bổ sung lớp phòng vệ CSRF cùng với cờ SameSite=Lax của Cookie phiên.
 */
export function verifySameOrigin(req: NextRequest): NextResponse | null {
  const originHeader = req.headers.get("origin");
  if (!originHeader) {
    return null;
  }

  const hostHeader = (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (!hostHeader) {
    return fail("CSRF_ORIGIN_MISMATCH", "Không xác định được máy chủ đích.", 403);
  }

  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.host.toLowerCase() !== hostHeader) {
      return fail(
        "CSRF_ORIGIN_MISMATCH",
        "Yêu cầu ghi bị từ chối do nguồn gốc (Origin) không khớp máy chủ.",
        403
      );
    }
    return null;
  } catch {
    return fail(
      "CSRF_ORIGIN_MISMATCH",
      "Tiêu đề Origin trong yêu cầu không hợp lệ.",
      403
    );
  }
}

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export async function createSessionToken(
  user: SafeUser,
  ttlSeconds = getSessionTtlSeconds()
) {
  return new SignJWT({
    userId: user.id,
    role: user.role,
    email: user.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSecretKey());
}

export async function setSessionCookie(user: SafeUser, req?: NextRequest) {
  const ttlSeconds = getSessionTtlSeconds();
  const token = await createSessionToken(user, ttlSeconds);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: ttlSeconds,
  });
}

export async function clearSessionCookie(req?: NextRequest) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    const userId = Number(payload.userId);
    if (!Number.isInteger(userId) || userId <= 0) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
      },
    });

    if (!user) return null;

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role as UserRole,
    };
  } catch {
    return null;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function fail(
  code: string,
  message: string,
  status = 400,
  headers?: HeadersInit
) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}
