import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/auth";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return ok({ status: "ok" });
  } catch {
    return fail("DB_UNAVAILABLE", "Không thể kết nối cơ sở dữ liệu.", 500);
  }
}
