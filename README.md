# VNPT HelpDesk — Hệ thống quản lý yêu cầu hỗ trợ kỹ thuật

VNPT HelpDesk là ứng dụng web bản mẫu (MVP) chạy cục bộ với dữ liệu giả lập, phục vụ báo cáo thực tập chuyên ngành Công nghệ Thông tin về quy trình tiếp nhận, phân công, khắc phục và đóng yêu cầu hỗ trợ kỹ thuật gắn với bối cảnh VNPT Kiến An – Hải Phòng. Ứng dụng không kết nối trực tiếp vào hệ thống lõi nội bộ của VNPT và không thu thập dữ liệu thuê bao thật.

## 1. Phạm vi nghiệp vụ và vai trò

| Vai trò | Phạm vi quyền và thao tác chính |
| --- | --- |
| Khách hàng (`CUSTOMER`) | Gửi yêu cầu hỗ trợ mới qua web, theo dõi phiếu của cá nhân, xem kết quả khắc phục và xác nhận nghiệm thu đóng phiếu. |
| Kỹ thuật viên (`TECHNICIAN`) | Xem các phiếu được phân công cho mình, chuyển sang **Đang xử lý** và ghi biên bản kết quả để chuyển **Đã xử lý**. |
| Quản trị viên (`ADMIN`) | Giám sát toàn bộ phiếu, phân công hoặc điều chuyển kỹ thuật viên, đặt mức ưu tiên thủ công và có thể đóng phiếu thay khách hàng (bắt buộc nhập lý do đóng thay). |

Vòng đời xử lý tuần tự gồm 5 trạng thái: **Mới tiếp nhận (`NEW`) → Đã phân công (`ASSIGNED`) → Đang xử lý (`IN_PROGRESS`) → Đã xử lý (`RESOLVED`) → Đã đóng (`CLOSED`)**. Khi phiếu đang ở `ASSIGNED` hoặc `IN_PROGRESS`, quản trị viên có thể điều chuyển kỹ thuật viên mà vẫn giữ nguyên trạng thái hiện hành; mọi thay đổi trạng thái và điều chuyển đều ghi vết có cấu trúc (`from_status`, `to_status`, `from_technician_id`, `to_technician_id`) trong bảng `ticket_events`.

## 2. Kiến trúc và quản trị CSDL

Hệ thống sử dụng TypeScript, Next.js (App Router)/React, Tailwind CSS, Prisma ORM và SQLite (`prisma/dev.db`); danh mục phiên bản chính xác được khóa cứng tại `package-lock.json`.

- **Bảo mật & kiểm soát truy cập:** Mật khẩu băm bằng `bcryptjs` (cost factor 10, salt ngẫu nhiên); phiên dùng JWT ký `HS256` lưu trong cookie `HttpOnly`, `SameSite=Lax`, cờ `Secure` cấu hình cho HTTPS; kiểm tra tiêu đề `Origin` cho các yêu cầu ghi dữ liệu, giới hạn tần suất đăng nhập sai (`HTTP 429`), phân tách quyền đọc và quyền ghi tại tầng API máy chủ.
- **Nhất quán giao dịch & chống ghi đè đồng thời:** Kiểm tra điều kiện quyền, trạng thái và phiên bản (`version` / `expectedVersion`) kết hợp cập nhật có điều kiện ngay trong `prisma.$transaction`; trả `HTTP 409 Conflict` khi xung đột đồng thời hoặc chuyển trạng thái trái quy trình.
- **Quản trị CSDL SQLite:** Migration SQL thật (`prisma/migrations/`) tích hợp ràng buộc miền `CHECK` và khóa ngoại `ON DELETE RESTRICT`; hỗ trợ sao lưu nhất quán bằng SQLite Online Backup API (`npm run db:backup`), phục hồi kiểm chứng sang tệp độc lập (`npm run db:restore-verify`) và kiểm toán `PRAGMA integrity_check`, `foreign_key_check`, `EXPLAIN QUERY PLAN` (`npm run db:audit`).

## 3. Khởi chạy và kiểm thử tái lập

```bash
# 1. Tạo tệp .env từ .env.example và thiết lập SESSION_SECRET (>= 32 ký tự), DEMO_PASSWORD cục bộ
npm ci
npm run db:setup        # Sinh Prisma Client, áp dụng migration và nạp 5 tài khoản + 10 phiếu mẫu
npm run typecheck       # Kiểm tra kiểu tĩnh TypeScript
npm run build           # Biên dịch bản production
npm run start           # Khởi chạy tại http://localhost:3000

# 2. Quản trị CSDL và chạy kiểm thử kỹ thuật tái lập KT01–KT08
npm run db:audit        # Kiểm toán DDL, CHECK/FK, EXPLAIN QUERY PLAN và đối chiếu SQL GROUP BY
npm run db:backup       # Sao lưu nhất quán sang backups/ (đã loại trừ khỏi Git)
npm run db:restore-verify
npm run test:kt         # Chạy 8 kịch bản KT01–KT08 trên máy chủ đang hoạt động
```

> Lưu ý bảo mật: Tệp `.env`, CSDL `prisma/dev.db*` và thư mục `backups/` đã được loại trừ trong `.gitignore`. Không công khai khóa bí mật hoặc mật khẩu tài khoản mẫu lên kho lưu trữ công khai.

## 4. Nguồn gốc mã nguồn và giấy phép thư viện

Ứng dụng sử dụng các thư viện mã nguồn mở tiêu chuẩn (`Next.js`, `React`, `Tailwind CSS`, `jose`, `bcryptjs` theo giấy phép MIT; `Prisma` theo Apache-2.0; `Lucide` theo ISC). Toàn bộ lược đồ CSDL, 11 API Route Handlers, cơ chế kiểm soát quyền/đồng thời, các kịch bản quản trị/kiểm thử và 5 màn hình giao diện React được tổ chức và phát triển trực tiếp cho phạm vi đề tài, không sao chép từ mẫu quản trị thương mại có sẵn.

## 5. Kết quả kiểm thử và tài liệu liên quan

- **Kiểm thử đầu – cuối thủ công (TC01–TC12):** 12/12 ca đạt trên bản biên dịch production (`next start`), kèm bộ ảnh minh chứng chụp theo đúng thứ tự thực thi.
- **Kiểm thử kỹ thuật bổ sung (KT01–KT08):** 8/8 ca đạt qua `npm run test:kt`, bao phủ xác thực đầu vào/CSRF/rate-limit, quyền ghi chéo vai trò, chặn nhảy cóc trạng thái, cập nhật đồng thời & điều chuyển KTV, rollback giao dịch trên DB test, đối chiếu Dashboard với SQL + tìm kiếm tiếng Việt NFC/NFD, sao lưu–phục hồi–khởi động lại máy chủ và đa phiên độc lập.
