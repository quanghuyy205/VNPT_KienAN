import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function seedDatabase() {
  const demoPassword = process.env.DEMO_PASSWORD?.trim();
  if (!demoPassword) {
    throw new Error(
      "Thiếu biến môi trường DEMO_PASSWORD trong tệp .env cục bộ. Vui lòng sao chép từ .env.example trước khi chạy seed."
    );
  }
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const usersData = [
    {
      fullName: "Quản trị viên VNPT Kiến An",
      email: "admin@vnpt-demo.test",
      role: "ADMIN",
    },
    {
      fullName: "Trần Minh Tuấn (KTV)",
      email: "tech1@vnpt-demo.test",
      role: "TECHNICIAN",
    },
    {
      fullName: "Lê Hoàng Nam (KTV)",
      email: "tech2@vnpt-demo.test",
      role: "TECHNICIAN",
    },
    {
      fullName: "Nguyễn Văn An",
      email: "customer1@vnpt-demo.test",
      role: "CUSTOMER",
    },
    {
      fullName: "Phạm Thị Lan",
      email: "customer2@vnpt-demo.test",
      role: "CUSTOMER",
    },
  ];

  const usersByEmail: Record<string, { id: number; fullName: string }> = {};

  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, role: u.role },
      create: {
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        passwordHash,
      },
    });
    usersByEmail[u.email] = { id: user.id, fullName: user.fullName };
  }

  const existingTicketCount = await prisma.ticket.count();
  if (existingTicketCount > 0) {
    console.log(
      `Đã có ${existingTicketCount} ticket trong DB, bỏ qua seed ticket mẫu.`
    );
    return;
  }

  const admin = usersByEmail["admin@vnpt-demo.test"];
  const tech1 = usersByEmail["tech1@vnpt-demo.test"];
  const tech2 = usersByEmail["tech2@vnpt-demo.test"];
  const cust1 = usersByEmail["customer1@vnpt-demo.test"];
  const cust2 = usersByEmail["customer2@vnpt-demo.test"];

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000);

  const sampleTickets = [
    {
      code: "TK-000001",
      customerId: cust1.id,
      technicianId: null,
      title: "Mất kết nối Internet hoàn toàn từ sáng",
      description:
        "Đèn LOS trên modem Wi-Fi nhấp nháy đỏ liên tục từ 7h sáng, không thể truy cập mạng.",
      category: "INTERNET",
      priority: "NORMAL",
      status: "NEW",
      contactPhone: "0225-000-101",
      serviceAddress: "Ngõ mẫu 12, khu vực Trần Thành Ngọ, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 1,
      createdAt: hoursAgo(2),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust1.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(2),
        },
      ],
    },
    {
      code: "TK-000002",
      customerId: cust2.id,
      technicianId: null,
      title: "MyTV báo lỗi không tải được danh sách kênh",
      description:
        "Mở ứng dụng MyTV trên TV phòng khách hiện vòng xoay tải mãi rồi báo lỗi mạng.",
      category: "TV",
      priority: "NORMAL",
      status: "NEW",
      contactPhone: "0225-000-102",
      serviceAddress: "Tuyến đường mẫu Phan Đăng Lưu, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 1,
      createdAt: hoursAgo(4),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust2.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(4),
        },
      ],
    },
    {
      code: "TK-000003",
      customerId: cust1.id,
      technicianId: tech1.id,
      title: "Tốc độ Internet buổi tối bị chậm bất thường",
      description:
        "Khoảng 19h–22h mạng rất chậm, xem video hay bị giật và ping tăng cao.",
      category: "INTERNET",
      priority: "HIGH",
      status: "ASSIGNED",
      contactPhone: "0225-000-101",
      serviceAddress: "Khu dân cư mẫu Ngọc Sơn, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 2,
      createdAt: hoursAgo(8),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust1.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(8),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech1.id,
          note: `Phân công cho ${tech1.fullName} (Ưu tiên: Cao).`,
          createdAt: hoursAgo(7),
        },
      ],
    },
    {
      code: "TK-000004",
      customerId: cust2.id,
      technicianId: tech2.id,
      title: "Điện thoại cố định không có tín hiệu chuông",
      description:
        "Nhấc máy điện thoại bàn không nghe thấy tiếng tút, người ngoài gọi vào không đổ chuông.",
      category: "PHONE",
      priority: "NORMAL",
      status: "ASSIGNED",
      contactPhone: "0225-000-102",
      serviceAddress: "Khu phố mẫu Quán Trữ, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 2,
      createdAt: hoursAgo(10),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust2.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(10),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech2.id,
          note: `Phân công cho ${tech2.fullName} (Ưu tiên: Bình thường).`,
          createdAt: hoursAgo(9),
        },
      ],
    },
    {
      code: "TK-000005",
      customerId: cust1.id,
      technicianId: tech1.id,
      title: "Modem Wi-Fi tự khởi động lại nhiều lần",
      description:
        "Modem bị nóng và tự khởi động lại khoảng 15–20 phút một lần, làm rớt mạng liên tục.",
      category: "INTERNET",
      priority: "HIGH",
      status: "IN_PROGRESS",
      contactPhone: "0225-000-101",
      serviceAddress: "Ngõ mẫu 25, khu vực Lãm Hà, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 3,
      createdAt: hoursAgo(18),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust1.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(18),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech1.id,
          note: `Phân công cho ${tech1.fullName} (Ưu tiên: Cao).`,
          createdAt: hoursAgo(16),
        },
        {
          actorId: tech1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(14),
        },
      ],
    },
    {
      code: "TK-000006",
      customerId: cust2.id,
      technicianId: tech2.id,
      title: "Đầu thu truyền hình không nhận điều khiển",
      description:
        "Đã thay pin mới cho điều khiển nhưng đầu thu MyTV không phản hồi khi bấm nút.",
      category: "TV",
      priority: "LOW",
      status: "IN_PROGRESS",
      contactPhone: "0225-000-102",
      serviceAddress: "Khu dân cư mẫu Đồng Hòa, Kiến An (dữ liệu giả lập)",
      resolutionNote: null,
      version: 3,
      createdAt: hoursAgo(22),
      resolvedAt: null,
      closedAt: null,
      events: [
        {
          actorId: cust2.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(22),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech2.id,
          note: `Phân công cho ${tech2.fullName} (Ưu tiên: Thấp).`,
          createdAt: hoursAgo(20),
        },
        {
          actorId: tech2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(17),
        },
      ],
    },
    {
      code: "TK-000007",
      customerId: cust1.id,
      technicianId: tech1.id,
      title: "Hỗ trợ đổi mật khẩu Wi-Fi và cấu hình lại băng tần",
      description:
        "Nhờ kỹ thuật hỗ trợ đổi mật khẩu Wi-Fi mới và tách riêng sóng 2.4GHz với 5GHz.",
      category: "INTERNET",
      priority: "NORMAL",
      status: "RESOLVED",
      contactPhone: "0225-000-101",
      serviceAddress: "Tổ dân phố mẫu Phù Liễn, Kiến An (dữ liệu giả lập)",
      resolutionNote:
        "Đã cấu hình đổi mật khẩu Wi-Fi và tách 2 băng tần 2.4GHz/5GHz ổn định theo yêu cầu khách hàng.",
      version: 4,
      createdAt: hoursAgo(30),
      resolvedAt: hoursAgo(24),
      closedAt: null,
      events: [
        {
          actorId: cust1.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(30),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech1.id,
          note: `Phân công cho ${tech1.fullName} (Ưu tiên: Bình thường).`,
          createdAt: hoursAgo(28),
        },
        {
          actorId: tech1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(26),
        },
        {
          actorId: tech1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "IN_PROGRESS",
          toStatus: "RESOLVED",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Đã cấu hình đổi mật khẩu Wi-Fi và tách 2 băng tần 2.4GHz/5GHz ổn định theo yêu cầu khách hàng.",
          createdAt: hoursAgo(24),
        },
      ],
    },
    {
      code: "TK-000008",
      customerId: cust2.id,
      technicianId: tech2.id,
      title: "Kiểm tra dây cáp quang ngoài ngõ bị võng thấp",
      description:
        "Đoạn dây cáp nối vào nhà bị chùng thấp sau đợt gió lớn, nhờ đơn vị hỗ trợ căng lại cho an toàn.",
      category: "OTHER",
      priority: "HIGH",
      status: "RESOLVED",
      contactPhone: "0225-000-102",
      serviceAddress: "Ngõ mẫu 8, khu vực Văn Đẩu, Kiến An (dữ liệu giả lập)",
      resolutionNote:
        "Đã cử kỹ thuật xuống cố định lại móc treo và căng gọn dây cáp quang đảm bảo an toàn.",
      version: 4,
      createdAt: hoursAgo(36),
      resolvedAt: hoursAgo(28),
      closedAt: null,
      events: [
        {
          actorId: cust2.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(36),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech2.id,
          note: `Phân công cho ${tech2.fullName} (Ưu tiên: Cao).`,
          createdAt: hoursAgo(34),
        },
        {
          actorId: tech2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(31),
        },
        {
          actorId: tech2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "IN_PROGRESS",
          toStatus: "RESOLVED",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Đã cử kỹ thuật xuống cố định lại móc treo và căng gọn dây cáp quang đảm bảo an toàn.",
          createdAt: hoursAgo(28),
        },
      ],
    },
    {
      code: "TK-000009",
      customerId: cust1.id,
      technicianId: tech1.id,
      title: "Khắc phục lỗi đứt dây nhảy quang trong nhà",
      description:
        "Dây nhảy quang nối từ hộp tường vào modem bị gập gãy khiến đèn PON tắt.",
      category: "INTERNET",
      priority: "HIGH",
      status: "CLOSED",
      contactPhone: "0225-000-101",
      serviceAddress: "Khu dân cư mẫu Nam Sơn, Kiến An (dữ liệu giả lập)",
      resolutionNote:
        "Đã thay dây nhảy quang mới, đo suy hao đạt chuẩn và kiểm tra kết nối thành công.",
      version: 5,
      createdAt: hoursAgo(60),
      resolvedAt: hoursAgo(50),
      closedAt: hoursAgo(48),
      events: [
        {
          actorId: cust1.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(60),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech1.id,
          note: `Phân công cho ${tech1.fullName} (Ưu tiên: Cao).`,
          createdAt: hoursAgo(58),
        },
        {
          actorId: tech1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(54),
        },
        {
          actorId: tech1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "IN_PROGRESS",
          toStatus: "RESOLVED",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Đã thay dây nhảy quang mới, đo suy hao đạt chuẩn và kiểm tra kết nối thành công.",
          createdAt: hoursAgo(50),
        },
        {
          actorId: cust1.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "RESOLVED",
          toStatus: "CLOSED",
          fromTechnicianId: tech1.id,
          toTechnicianId: tech1.id,
          note: "Khách hàng xác nhận đã xử lý ổn định và đóng yêu cầu.",
          createdAt: hoursAgo(48),
        },
      ],
    },
    {
      code: "TK-000010",
      customerId: cust2.id,
      technicianId: tech2.id,
      title: "Hỗ trợ cài đặt lại ứng dụng MyTV trên Smart TV",
      description:
        "TV vừa khôi phục cài đặt gốc nên bị mất tài khoản đăng nhập dịch vụ truyền hình.",
      category: "TV",
      priority: "LOW",
      status: "CLOSED",
      contactPhone: "0225-000-102",
      serviceAddress: "Khu dân cư mẫu Tràng Minh, Kiến An (dữ liệu giả lập)",
      resolutionNote:
        "Đã cài đặt lại ứng dụng MyTV và đăng nhập tài khoản dịch vụ cho khách hàng.",
      version: 5,
      createdAt: hoursAgo(72),
      resolvedAt: hoursAgo(66),
      closedAt: hoursAgo(64),
      events: [
        {
          actorId: cust2.id,
          eventType: "CREATED",
          fromStatus: null,
          toStatus: "NEW",
          fromTechnicianId: null,
          toTechnicianId: null,
          note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          createdAt: hoursAgo(72),
        },
        {
          actorId: admin.id,
          eventType: "ASSIGNED",
          fromStatus: "NEW",
          toStatus: "ASSIGNED",
          fromTechnicianId: null,
          toTechnicianId: tech2.id,
          note: `Phân công cho ${tech2.fullName} (Ưu tiên: Thấp).`,
          createdAt: hoursAgo(70),
        },
        {
          actorId: tech2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.",
          createdAt: hoursAgo(68),
        },
        {
          actorId: tech2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "IN_PROGRESS",
          toStatus: "RESOLVED",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Đã cài đặt lại ứng dụng MyTV và đăng nhập tài khoản dịch vụ cho khách hàng.",
          createdAt: hoursAgo(66),
        },
        {
          actorId: cust2.id,
          eventType: "STATUS_CHANGED",
          fromStatus: "RESOLVED",
          toStatus: "CLOSED",
          fromTechnicianId: tech2.id,
          toTechnicianId: tech2.id,
          note: "Khách hàng xác nhận đóng yêu cầu.",
          createdAt: hoursAgo(64),
        },
      ],
    },
  ];

  for (const t of sampleTickets) {
    await prisma.ticket.create({
      data: {
        code: t.code,
        customerId: t.customerId,
        technicianId: t.technicianId,
        title: t.title,
        description: t.description,
        category: t.category,
        priority: t.priority,
        status: t.status,
        contactPhone: t.contactPhone,
        serviceAddress: t.serviceAddress,
        resolutionNote: t.resolutionNote,
        version: t.version,
        createdAt: t.createdAt,
        resolvedAt: t.resolvedAt,
        closedAt: t.closedAt,
        events: {
          create: t.events,
        },
      },
    });
  }

  console.log(
    `Seed thành công: ${usersData.length} tài khoản và ${sampleTickets.length} ticket mẫu.`
  );
}

const isDirectRun = process.argv[1]?.endsWith("seed.ts");
if (isDirectRun) {
  seedDatabase()
    .catch((err) => {
      console.error("Lỗi khi seed dữ liệu:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
