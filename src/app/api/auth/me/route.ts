import { fail, getCurrentUser, ok } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return fail(
      "UNAUTHORIZED",
      "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
      401
    );
  }
  return ok(user, 200);
}
