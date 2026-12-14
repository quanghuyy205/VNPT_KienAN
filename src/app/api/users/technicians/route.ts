import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  if (user.role !== "ADMIN") {
    return fail(
      "FORBIDDEN",
      "Chỉ quản trị viên mới có quyền truy cập danh sách kỹ thuật viên.",
      403
    );
  }

  const technicians = await prisma.user.findMany({
    where: { role: "TECHNICIAN" },
    select: {
      id: true,
      fullName: true,
      email: true,
    },
    orderBy: { id: "asc" },
  });

  return ok(technicians, 200);
}
