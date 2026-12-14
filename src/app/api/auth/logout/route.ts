import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, verifySameOrigin } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  await clearSessionCookie(req);
  return new NextResponse(null, { status: 204 });
}
