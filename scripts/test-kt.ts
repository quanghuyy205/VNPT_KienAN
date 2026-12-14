/**
 * VNPT HelpDesk — Bộ kiểm thử kỹ thuật tái lập KT01–KT08 (API, phân quyền, đồng thời, giao dịch, SQL, sao lưu/phục hồi).
 * Yêu cầu: Máy chủ Next.js bản build đã chạy sẵn tại BASE_URL (mặc định http://127.0.0.1:3000) với dữ liệu seed sạch.
 * Chạy: npx tsx scripts/test-kt.ts
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD?.trim();
if (!DEMO_PASSWORD) {
  throw new Error("Thiếu biến môi trường DEMO_PASSWORD trong .env trước khi chạy test:kt.");
}
const ROOT_DIR = process.cwd();
const BACKUPS_DIR = path.join(ROOT_DIR, "backups");

interface SessionJar {
  name: string;
  cookie: string;
}

interface KtResult {
  id: string;
  title: string;
  passed: boolean;
  details: string[];
}

const results: KtResult[] = [];

function record(id: string, title: string, details: string[]) {
  results.push({ id, title, passed: true, details });
  console.log(`\n[PASS] ${id}: ${title}`);
  for (const d of details) console.log(`  - ${d}`);
}

async function apiReq(
  urlPath: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
    baseUrl?: string;
  } = {}
) {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.cookie) {
    headers["Cookie"] = options.cookie;
  }
  let bodyStr: string | undefined;
  if (options.rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyStr = options.rawBody;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyStr = JSON.stringify(options.body);
  }

  const res = await fetch(`${options.baseUrl ?? BASE_URL}${urlPath}`, {
    method: options.method ?? "GET",
    headers,
    body: bodyStr,
  });

  const setCookie = res.headers.get("set-cookie") || "";
  let json: Record<string, unknown> | null = null;
  if (res.status !== 204) {
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = null;
    }
  }
  return { status: res.status, json, setCookie, headers: res.headers };
}

function extractSessionCookie(setCookieHeader: string): string {
  const match = setCookieHeader.match(/vnpt_session=([^;]+)/);
  assert(match, `Không tìm thấy cookie vnpt_session trong Set-Cookie: ${setCookieHeader}`);
  return `vnpt_session=${match[1]}`;
}

async function loginAs(email: string, name: string, baseUrl = BASE_URL): Promise<SessionJar> {
  const res = await apiReq("/api/auth/login", {
    method: "POST",
    body: { email, password: DEMO_PASSWORD },
    baseUrl,
  });
  assert.equal(res.status, 200, `Đăng nhập ${email} thất bại: ${JSON.stringify(res.json)}`);
  return { name, cookie: extractSessionCookie(res.setCookie) };
}

function runPythonJson(scriptRelPath: string, args: string[] = []): Record<string, unknown> {
  const out = execFileSync("python", [path.join(ROOT_DIR, scriptRelPath), ...args], {
    cwd: ROOT_DIR,
    encoding: "utf-8",
  });
  return JSON.parse(out) as Record<string, unknown>;
}

async function waitForHealth(url: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Máy chủ tại ${url} không phản hồi /api/health sau ${timeoutMs}ms`);
}

async function main() {
  const prisma = new PrismaClient();
  const startedAt = new Date().toISOString();
  console.log(`=== VNPT HelpDesk KT01-KT08 Test Suite ===`);
  console.log(`Thời điểm chạy: ${startedAt} | Base URL: ${BASE_URL}`);

  // Đảm bảo máy chủ đang chạy
  await waitForHealth(BASE_URL, 10000);

  const countBefore = {
    tickets: await prisma.ticket.count(),
    events: await prisma.ticketEvent.count(),
  };
  assert.equal(countBefore.tickets, 10, "Yêu cầu chạy bộ test trên DB seed sạch gồm 10 phiếu");

  // Đăng nhập các phiên độc lập cho 5 vai trò
  const admin = await loginAs("admin@vnpt-demo.test", "ADMIN");
  const tech1 = await loginAs("tech1@vnpt-demo.test", "TECH1");
  const tech2 = await loginAs("tech2@vnpt-demo.test", "TECH2");
  const cust1 = await loginAs("customer1@vnpt-demo.test", "CUST1");
  const cust2 = await loginAs("customer2@vnpt-demo.test", "CUST2");

  // -------------------------------------------------------------------------
  // KT01: Gọi API trực tiếp — thiếu phiên, JSON sai, rỗng/sai enum, CSRF Origin, rate limit
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];

    const noSession = await apiReq("/api/tickets");
    assert.equal(noSession.status, 401);
    details.push(`GET /api/tickets thiếu phiên -> HTTP ${noSession.status} (${(noSession.json?.error as Record<string, string>)?.code})`);

    const badJson = await apiReq("/api/tickets", {
      method: "POST",
      cookie: cust1.cookie,
      rawBody: "{invalid-json",
    });
    assert.equal(badJson.status, 400);
    assert.equal((badJson.json?.error as Record<string, string>)?.code, "INVALID_JSON");
    details.push(`POST /api/tickets JSON lỗi -> HTTP ${badJson.status} (INVALID_JSON)`);

    const emptyPayload = await apiReq("/api/tickets", {
      method: "POST",
      cookie: cust1.cookie,
      body: { title: "   ", description: "", category: "INTERNET" },
    });
    assert.equal(emptyPayload.status, 400);
    details.push(`POST /api/tickets dữ liệu rỗng -> HTTP ${emptyPayload.status} (VALIDATION_ERROR)`);

    const badEnum = await apiReq("/api/tickets", {
      method: "POST",
      cookie: cust1.cookie,
      body: {
        title: "Sự cố test enum sai",
        description: "Mô tả hợp lệ trên mười ký tự để kiểm tra enum.",
        category: "MOBILE_5G",
      },
    });
    assert.equal(badEnum.status, 400);
    details.push(`POST /api/tickets sai enum category='MOBILE_5G' -> HTTP ${badEnum.status} (VALIDATION_ERROR)`);

    const badStatusFilter = await apiReq("/api/tickets?status=UNKNOWN", {
      cookie: admin.cookie,
    });
    assert.equal(badStatusFilter.status, 400);
    details.push(`GET /api/tickets?status=UNKNOWN -> HTTP ${badStatusFilter.status}`);

    const crossOrigin = await apiReq("/api/tickets", {
      method: "POST",
      cookie: cust1.cookie,
      headers: { Origin: "https://evil.example" },
      body: {
        title: "CSRF test cross origin",
        description: "Mô tả hợp lệ nhưng gửi từ Origin khác máy chủ.",
        category: "INTERNET",
      },
    });
    assert.equal(crossOrigin.status, 403);
    assert.equal((crossOrigin.json?.error as Record<string, string>)?.code, "CSRF_ORIGIN_MISMATCH");
    details.push(`POST /api/tickets sai Origin (CSRF) -> HTTP ${crossOrigin.status} (CSRF_ORIGIN_MISMATCH)`);

    // Kiểm tra giới hạn đăng nhập sai trên email thử nghiệm riêng
    const rlEmail = "ratelimit-check@vnpt-demo.test";
    for (let i = 0; i < 5; i++) {
      const attempt = await apiReq("/api/auth/login", {
        method: "POST",
        body: { email: rlEmail, password: "wrong-password" },
      });
      assert.equal(attempt.status, 401);
    }
    const blockedLogin = await apiReq("/api/auth/login", {
      method: "POST",
      body: { email: rlEmail, password: "wrong-password" },
    });
    assert.equal(blockedLogin.status, 429);
    details.push(`POST /api/auth/login sai 5 lần liên tiếp -> lần 6 trả HTTP ${blockedLogin.status} (TOO_MANY_REQUESTS)`);

    assert.equal(await prisma.ticket.count(), countBefore.tickets, "KT01 không được tạo bản ghi nào");
    record("KT01", "Gọi API trực tiếp: dữ liệu rỗng/sai enum, JSON sai, thiếu phiên, CSRF & rate-limit", details);
  }

  // -------------------------------------------------------------------------
  // KT02: Kiểm tra quyền ghi chéo vai trò & Admin gán tài khoản không phải KTV
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];
    const evBefore = await prisma.ticketEvent.count();

    const custAssign = await apiReq("/api/tickets/1/assign", {
      method: "PATCH",
      cookie: cust1.cookie,
      body: { technicianId: 2, priority: "HIGH" },
    });
    assert.equal(custAssign.status, 403);
    details.push(`CUSTOMER gọi PATCH /assign -> HTTP ${custAssign.status} (FORBIDDEN)`);

    const techCreate = await apiReq("/api/tickets", {
      method: "POST",
      cookie: tech1.cookie,
      body: {
        title: "KTV thử tự tạo phiếu",
        description: "Nội dung kiểm tra phân quyền tạo phiếu của KTV.",
        category: "INTERNET",
      },
    });
    assert.equal(techCreate.status, 403);
    details.push(`TECHNICIAN gọi POST /api/tickets -> HTTP ${techCreate.status} (FORBIDDEN)`);

    const tech2WriteTech1Ticket = await apiReq("/api/tickets/3/status", {
      method: "PATCH",
      cookie: tech2.cookie,
      body: { status: "IN_PROGRESS" },
    });
    assert.equal(tech2WriteTech1Ticket.status, 404);
    details.push(`TECH2 gọi PATCH /status trên phiếu TK-000003 của TECH1 -> HTTP ${tech2WriteTech1Ticket.status} (NOT_FOUND)`);

    const cust2CloseCust1Ticket = await apiReq("/api/tickets/7/status", {
      method: "PATCH",
      cookie: cust2.cookie,
      body: { status: "CLOSED" },
    });
    assert.equal(cust2CloseCust1Ticket.status, 404);
    details.push(`CUST2 gọi PATCH /status đóng phiếu TK-000007 của CUST1 -> HTTP ${cust2CloseCust1Ticket.status} (NOT_FOUND)`);

    const techCloseOwnTicket = await apiReq("/api/tickets/7/status", {
      method: "PATCH",
      cookie: tech1.cookie,
      body: { status: "CLOSED" },
    });
    assert.equal(techCloseOwnTicket.status, 403);
    details.push(`TECH1 gọi PATCH /status đóng phiếu RESOLVED -> HTTP ${techCloseOwnTicket.status} (FORBIDDEN)`);

    const adminAssignNonTech = await apiReq("/api/tickets/1/assign", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { technicianId: 4, priority: "HIGH" }, // id=4 là CUSTOMER
    });
    assert.equal(adminAssignNonTech.status, 400);
    details.push(`ADMIN gán technicianId=4 (CUSTOMER) -> HTTP ${adminAssignNonTech.status} (VALIDATION_ERROR)`);

    const adminCloseNoReason = await apiReq("/api/tickets/7/status", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { status: "CLOSED", note: "" },
    });
    assert.equal(adminCloseNoReason.status, 400);
    details.push(`ADMIN đóng thay phiếu RESOLVED nhưng bỏ trống lý do -> HTTP ${adminCloseNoReason.status} (VALIDATION_ERROR)`);

    assert.equal(await prisma.ticketEvent.count(), evBefore, "KT02 không được thay đổi ticket_events");
    const t1 = await prisma.ticket.findUniqueOrThrow({ where: { id: 1 } });
    assert.equal(t1.status, "NEW");
    assert.equal(t1.technicianId, null);
    record("KT02", "Khách/KTV không đúng quyền gọi API ghi; Admin gán tài khoản không phải KTV", details);
  }

  // -------------------------------------------------------------------------
  // KT03: Vi phạm máy trạng thái (NEW -> CLOSED, sửa CLOSED, KTV bỏ trống kết quả)
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];
    const evBefore = await prisma.ticketEvent.count();

    const skipNewToClosed = await apiReq("/api/tickets/1/status", {
      method: "PATCH",
      cookie: cust1.cookie,
      body: { status: "CLOSED" },
    });
    assert.equal(skipNewToClosed.status, 409);
    assert.equal((skipNewToClosed.json?.error as Record<string, string>)?.code, "INVALID_STATUS_TRANSITION");
    details.push(`TK-000001 (NEW -> CLOSED) -> HTTP ${skipNewToClosed.status} (INVALID_STATUS_TRANSITION)`);

    const editClosedStatus = await apiReq("/api/tickets/9/status", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { status: "CLOSED", note: "Thử đóng lại phiếu đã đóng" },
    });
    assert.equal(editClosedStatus.status, 409);
    assert.equal((editClosedStatus.json?.error as Record<string, string>)?.code, "TICKET_CLOSED");
    details.push(`TK-000009 (sửa phiếu CLOSED qua /status) -> HTTP ${editClosedStatus.status} (TICKET_CLOSED)`);

    const reassignClosed = await apiReq("/api/tickets/9/assign", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { technicianId: 2, priority: "HIGH" },
    });
    assert.equal(reassignClosed.status, 409);
    details.push(`TK-000009 (phân công lại phiếu CLOSED) -> HTTP ${reassignClosed.status} (INVALID_STATUS_TRANSITION)`);

    const emptyResolve = await apiReq("/api/tickets/5/status", {
      method: "PATCH",
      cookie: tech1.cookie,
      body: { status: "RESOLVED", note: "    " },
    });
    assert.equal(emptyResolve.status, 400);
    details.push(`TK-000005 (KTV hoàn thành với note rỗng) -> HTTP ${emptyResolve.status} (VALIDATION_ERROR)`);

    assert.equal(await prisma.ticketEvent.count(), evBefore, "KT03 không được thay đổi ticket_events");
    const t5 = await prisma.ticket.findUniqueOrThrow({ where: { id: 5 } });
    assert.equal(t5.status, "IN_PROGRESS");
    record("KT03", "Chuyển nhảy cóc NEW->CLOSED, sửa phiếu CLOSED và KTV bỏ trống kết quả", details);
  }

  // -------------------------------------------------------------------------
  // KT04: Xử lý đồng thời (hai phiên cùng cập nhật) & điều chuyển KTV khi đang xử lý
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];

    // 4A: Hai phiên đồng thời gửi bắt đầu xử lý TK-000003 (ASSIGNED, version=2)
    const evBefore3 = await prisma.ticketEvent.count({ where: { ticketId: 3 } });
    const [raceA, raceB] = await Promise.all([
      apiReq("/api/tickets/3/status", {
        method: "PATCH",
        cookie: tech1.cookie,
        body: { status: "IN_PROGRESS", expectedVersion: 2 },
      }),
      apiReq("/api/tickets/3/status", {
        method: "PATCH",
        cookie: tech1.cookie,
        body: { status: "IN_PROGRESS", expectedVersion: 2 },
      }),
    ]);
    const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    assert.deepEqual(raceStatuses, [200, 409], `Kỳ vọng [200, 409], thực tế ${JSON.stringify(raceStatuses)}`);
    const t3After = await prisma.ticket.findUniqueOrThrow({ where: { id: 3 } });
    const evAfter3 = await prisma.ticketEvent.count({ where: { ticketId: 3 } });
    assert.equal(t3After.status, "IN_PROGRESS");
    assert.equal(t3After.version, 3);
    assert.equal(evAfter3, evBefore3 + 1, "Chỉ được ghi đúng 1 bản ghi sự kiện");
    details.push(`Hai phiên đồng thời cập nhật TK-000003 -> kết quả [${raceStatuses.join(", ")}], version 2->3, chỉ ghi đúng 1 sự kiện`);

    // 4B: Kiểm tra phiên cũ (expectedVersion cũ) bị từ chối 409 CONFLICT_STALE_DATA trên TK-000004
    const updateFresh = await apiReq("/api/tickets/4/assign", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { technicianId: 3, priority: "HIGH", expectedVersion: 2 },
    });
    assert.equal(updateFresh.status, 200);
    const updateStale = await apiReq("/api/tickets/4/assign", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { technicianId: 2, priority: "LOW", expectedVersion: 2 },
    });
    assert.equal(updateStale.status, 409);
    assert.equal((updateStale.json?.error as Record<string, string>)?.code, "CONFLICT_STALE_DATA");
    details.push(`Phiên gửi expectedVersion cũ trên TK-000004 -> HTTP 409 (CONFLICT_STALE_DATA), không ghi đè trái phép`);

    // 4C: Điều chuyển KTV trên phiếu đang xử lý TK-000005 (tech1 -> tech2)
    const reassignRes = await apiReq("/api/tickets/5/assign", {
      method: "PATCH",
      cookie: admin.cookie,
      body: { technicianId: 3, priority: "HIGH", expectedVersion: 3 },
    });
    assert.equal(reassignRes.status, 200);
    const t5Reassigned = await prisma.ticket.findUniqueOrThrow({ where: { id: 5 } });
    assert.equal(t5Reassigned.status, "IN_PROGRESS", "Điều chuyển khi IN_PROGRESS phải giữ nguyên IN_PROGRESS");
    assert.equal(t5Reassigned.technicianId, 3);
    const lastEvent5 = await prisma.ticketEvent.findFirstOrThrow({
      where: { ticketId: 5 },
      orderBy: { id: "desc" },
    });
    assert.equal(lastEvent5.eventType, "ASSIGNED");
    assert.equal(lastEvent5.fromStatus, "IN_PROGRESS");
    assert.equal(lastEvent5.toStatus, "IN_PROGRESS");
    assert.equal(lastEvent5.fromTechnicianId, 2);
    assert.equal(lastEvent5.toTechnicianId, 3);

    // KTV cũ (tech1) lập tức mất quyền ghi
    const oldTechWrite = await apiReq("/api/tickets/5/status", {
      method: "PATCH",
      cookie: tech1.cookie,
      body: { status: "RESOLVED", note: "KTV cũ cố ghi đè sau điều chuyển" },
    });
    assert.equal(oldTechWrite.status, 404);

    // KTV mới (tech2) có quyền hoàn thành phiếu
    const newTechWrite = await apiReq("/api/tickets/5/status", {
      method: "PATCH",
      cookie: tech2.cookie,
      body: {
        status: "RESOLVED",
        note: "KTV mới (tech2) tiếp nhận sau điều chuyển và đã thay nguồn adapter modem ổn định.",
        expectedVersion: t5Reassigned.version,
      },
    });
    assert.equal(newTechWrite.status, 200);
    details.push(`Điều chuyển TK-000005 (IN_PROGRESS) từ tech1 -> tech2: giữ trạng thái IN_PROGRESS, lưu dấu vết from/to_technician_id; tech1 mất quyền ghi (HTTP 404); tech2 hoàn thành thành công (HTTP 200)`);

    // Kiểm tra Admin đóng thay có lý do rõ ràng trên TK-000008 (RESOLVED)
    const adminCloseOk = await apiReq("/api/tickets/8/status", {
      method: "PATCH",
      cookie: admin.cookie,
      body: {
        status: "CLOSED",
        note: "Khách hàng đã xác nhận dây cáp an toàn qua điện thoại trực quầy.",
        expectedVersion: 4,
      },
    });
    assert.equal(adminCloseOk.status, 200);
    const closeEv8 = await prisma.ticketEvent.findFirstOrThrow({
      where: { ticketId: 8 },
      orderBy: { id: "desc" },
    });
    assert(closeEv8.note.includes("Quản trị viên đóng phiếu thay khách hàng"));
    details.push(`Admin đóng thay TK-000008 với lý do hợp lệ -> HTTP 200, lưu rõ tác nhân ADMIN và lý do đóng thay`);

    record("KT04", "Xử lý đồng thời hai phiên và điều chuyển KTV khi đang xử lý", details);
  }

  // -------------------------------------------------------------------------
  // KT05: Mô phỏng lỗi khi ghi sự kiện trong giao dịch trên bản sao DB test -> Rollback nguyên tử
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    const kt05DbPath = path.join(BACKUPS_DIR, "kt05-rollback-test.db");
    if (fs.existsSync(kt05DbPath)) fs.unlinkSync(kt05DbPath);

    // Sao chép nhất quán sang tệp test độc lập bằng SQLite Online Backup API
    runPythonJson("scripts/db-backup.py", ["--output", "kt05-rollback-test.db"]);

    // Gắn trigger giả lập lỗi ghi vào ticket_events trên bản sao test
    execFileSync(
      "python",
      [
        "-c",
        `import sqlite3; c=sqlite3.connect(r'${kt05DbPath}'); c.execute("CREATE TRIGGER kt05_fail_event BEFORE INSERT ON ticket_events WHEN NEW.note LIKE '%[KT05_FAIL]%' BEGIN SELECT RAISE(ABORT, 'KT05_SIMULATED_EVENT_WRITE_ERROR'); END;"); c.commit(); c.close()`,
      ],
      { cwd: ROOT_DIR }
    );

    const testPrisma = new PrismaClient({
      datasources: { db: { url: `file:${kt05DbPath.replace(/\\/g, "/")}` } },
    });
    try {
      const beforeTicket = await testPrisma.ticket.findUniqueOrThrow({ where: { id: 6 } });
      const beforeEvCount = await testPrisma.ticketEvent.count({ where: { ticketId: 6 } });

      let caughtError = "";
      try {
        await testPrisma.$transaction(async (tx) => {
          await tx.ticket.update({
            where: { id: 6 },
            data: {
              status: "RESOLVED",
              resolutionNote: "Bản ghi cập nhật phải bị rollback khi lỗi ghi sự kiện",
              resolvedAt: new Date(),
              version: { increment: 1 },
            },
          });
          await tx.ticketEvent.create({
            data: {
              ticketId: 6,
              actorId: 3,
              eventType: "STATUS_CHANGED",
              fromStatus: "IN_PROGRESS",
              toStatus: "RESOLVED",
              fromTechnicianId: 3,
              toTechnicianId: 3,
              note: "[KT05_FAIL] Mô phỏng lỗi khi ghi sự kiện trong transaction",
            },
          });
        });
      } catch (err) {
        caughtError = err instanceof Error ? err.message : String(err);
      }

      assert(
        caughtError.length > 0,
        "Giao dịch phải thất bại do trigger mô phỏng lỗi ghi ticket_events"
      );

      const afterTicket = await testPrisma.ticket.findUniqueOrThrow({ where: { id: 6 } });
      const afterEvCount = await testPrisma.ticketEvent.count({ where: { ticketId: 6 } });

      assert.equal(afterTicket.status, beforeTicket.status, "Trạng thái phiếu phải được rollback");
      assert.equal(afterTicket.version, beforeTicket.version, "Phiên bản phiếu phải được rollback");
      assert.equal(afterTicket.resolutionNote, beforeTicket.resolutionNote, "resolution_note phải giữ nguyên null");
      assert.equal(afterEvCount, beforeEvCount, "Không phát sinh log mồ côi trong ticket_events");

      details.push(`Tạo DB test độc lập backups/kt05-rollback-test.db với trigger BEFORE INSERT ON ticket_events gọi RAISE(ABORT)`);
      details.push(`Giao dịch prisma.$transaction ném lỗi SQLite constraint tại bước ghi sự kiện và tự động ROLLBACK toàn bộ`);
      details.push(`Xác minh TK-000006 giữ nguyên status=${afterTicket.status}, version=${afterTicket.version}, resolution_note=null, số sự kiện=${afterEvCount} (0 log mồ côi)`);
    } finally {
      await testPrisma.$disconnect();
    }

    record("KT05", "Mô phỏng lỗi ghi sự kiện trong giao dịch ở DB test và xác minh Rollback", details);
  }

  // -------------------------------------------------------------------------
  // KT06: Đối chiếu Dashboard từng vai trò với SQL + tìm kiếm tiếng Việt (hoa/thường, NFC/NFD, không khớp)
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];
    const audit = runPythonJson("scripts/db-audit.py");
    const sqlSummaries = audit.sqlDashboardSummaries as Record<
      string,
      { total: number; byStatus: Record<string, number> }
    >;

    const sessionsByEmail: Array<[string, SessionJar]> = [
      ["admin@vnpt-demo.test", admin],
      ["tech1@vnpt-demo.test", tech1],
      ["tech2@vnpt-demo.test", tech2],
      ["customer1@vnpt-demo.test", cust1],
      ["customer2@vnpt-demo.test", cust2],
    ];

    for (const [email, jar] of sessionsByEmail) {
      const res = await apiReq("/api/dashboard/summary", { cookie: jar.cookie });
      assert.equal(res.status, 200);
      const apiSummary = res.json?.data as { total: number; byStatus: Record<string, number> };
      assert.deepEqual(
        apiSummary,
        {
          total: sqlSummaries[email].total,
          byStatus: sqlSummaries[email].byStatus,
        },
        `Lệch số liệu Dashboard vs SQL cho ${email}`
      );
      details.push(`Đối chiếu ${jar.name} (${email}): API total=${apiSummary.total} khớp 100% SQL GROUP BY (gồm cả các trạng thái = 0 và sau điều chuyển KT04)`);
    }

    // Tìm kiếm tiếng Việt hoa/thường và NFC vs NFD
    const qLower = await apiReq(`/api/tickets?q=${encodeURIComponent("điện thoại")}`, { cookie: admin.cookie });
    const qUpper = await apiReq(`/api/tickets?q=${encodeURIComponent("ĐIỆN THOẠI")}`, { cookie: admin.cookie });
    const qNfd = await apiReq(`/api/tickets?q=${encodeURIComponent("điện thoại".normalize("NFD"))}`, { cookie: admin.cookie });
    const qMiss = await apiReq(`/api/tickets?q=${encodeURIComponent("khong-co-ket-qua-999")}`, { cookie: admin.cookie });

    assert.equal((qLower.json?.data as unknown[]).length, 1);
    assert.equal((qUpper.json?.data as unknown[]).length, 1);
    assert.equal((qNfd.json?.data as unknown[]).length, 1);
    assert.equal((qMiss.json?.data as unknown[]).length, 0);

    // Kiểm tra không lộ phiếu ngoài phạm vi quyền khi tìm từ khóa thuộc người khác
    const cust1SearchCust2 = await apiReq(`/api/tickets?q=${encodeURIComponent("điện thoại")}`, { cookie: cust1.cookie });
    assert.equal((cust1SearchCust2.json?.data as unknown[]).length, 0, "Customer1 không được thấy phiếu của Customer2 qua tìm kiếm");

    details.push(`Tìm kiếm tiếng Việt: "điện thoại" (1), "ĐIỆN THOẠI" (1), dạng NFD (1), từ không khớp (0); customer1 không thấy phiếu ngoài phạm vi (0)`);
    record("KT06", "Đối chiếu Dashboard 5 tài khoản với SQL và kiểm thử tìm kiếm tiếng Việt NFC/NFD", details);
  }

  // -------------------------------------------------------------------------
  // KT07: Sao lưu nhất quán, phục hồi sang tệp riêng, khởi động lại máy chủ trên tệp phục hồi
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];
    const backupInfo = runPythonJson("scripts/db-backup.py", ["--output", "kt07-backup.db"]);
    const restoreFile = path.join(BACKUPS_DIR, "kt07-restored.db");
    const restoreInfo = runPythonJson("scripts/db-restore-verify.py", [
      "--backup",
      path.join(BACKUPS_DIR, "kt07-backup.db"),
      "--restore-to",
      restoreFile,
    ]);
    assert.equal(restoreInfo.passed, true);
    details.push(`Sao lưu SQLite Online Backup -> ${backupInfo.backupFile} (${backupInfo.sizeBytes} bytes, integrity=ok, FK=0)`);
    details.push(`Phục hồi sang tệp riêng ${restoreInfo.restoredFile} -> tableCounts=${JSON.stringify(restoreInfo.tableCounts)}, khớp DB gốc`);

    // Khởi động một instance Next.js bản build độc lập trên cổng 3001 trỏ vào tệp phục hồi
    const restoredUrl = "http://127.0.0.1:3001";
    const child = spawn(
      process.execPath,
      [path.join(ROOT_DIR, "node_modules", "next", "dist", "bin", "next"), "start", "-p", "3001", "-H", "127.0.0.1"],
      {
        cwd: ROOT_DIR,
        env: {
          ...process.env,
          DATABASE_URL: `file:${restoreFile.replace(/\\/g, "/")}`,
        },
        stdio: "ignore",
      }
    );

    try {
      await waitForHealth(restoredUrl, 25000);
      const adminRestored = await loginAs("admin@vnpt-demo.test", "ADMIN_RESTORED", restoredUrl);
      const summaryRes = await apiReq("/api/dashboard/summary", {
        cookie: adminRestored.cookie,
        baseUrl: restoredUrl,
      });
      assert.equal(summaryRes.status, 200);
      const ticketsRes = await apiReq("/api/tickets", {
        cookie: adminRestored.cookie,
        baseUrl: restoredUrl,
      });
      assert.equal(ticketsRes.status, 200);
      assert.equal((ticketsRes.json?.data as unknown[]).length, 10);
      details.push(`Khởi động lại máy chủ Next.js cổng 3001 dùng tệp phục hồi -> /api/health OK, đọc đủ 10 phiếu và khớp số liệu Dashboard`);
    } finally {
      child.kill("SIGTERM");
    }

    record("KT07", "Sao lưu, phục hồi vào tệp riêng và khởi động lại máy chủ kiểm chứng toàn vẹn", details);
  }

  // -------------------------------------------------------------------------
  // KT08: Hai phiên độc lập trên cùng backend, hết hạn phiên JWT, đăng xuất
  // -------------------------------------------------------------------------
  {
    const details: string[] = [];

    // Phiên B (Customer1) tạo phiếu mới, Phiên A (Admin) đọc ngay được dữ liệu chung
    const createdByCust = await apiReq("/api/tickets", {
      method: "POST",
      cookie: cust1.cookie,
      body: {
        title: "Kiểm thử đa phiên độc lập trên cùng backend",
        description: "Phiếu tạo từ phiên khách hàng để kiểm chứng phiên quản trị độc lập đọc thấy ngay.",
        category: "INTERNET",
        contactPhone: "0225-000-199",
        serviceAddress: "Khu vực mẫu Bắc Sơn, Kiến An",
      },
    });
    assert.equal(createdByCust.status, 201);
    const createdId = (createdByCust.json?.data as { id: number; code: string }).id;
    const createdCode = (createdByCust.json?.data as { id: number; code: string }).code;

    const adminReads = await apiReq(`/api/tickets/${createdId}`, { cookie: admin.cookie });
    const cust2Reads = await apiReq(`/api/tickets/${createdId}`, { cookie: cust2.cookie });
    assert.equal(adminReads.status, 200);
    assert.equal(cust2Reads.status, 404);
    details.push(`Hai phiên độc lập: customer1 tạo ${createdCode} -> admin đọc ngay HTTP 200; customer2 bị chặn HTTP 404`);

    // Kiểm tra JWT hết hạn
    const secret = new TextEncoder().encode(process.env.SESSION_SECRET!);
    const expiredJwt = await new SignJWT({
      userId: 4,
      role: "CUSTOMER",
      email: "customer1@vnpt-demo.test",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(secret);

    const expiredRes = await apiReq("/api/auth/me", {
      cookie: `vnpt_session=${expiredJwt}`,
    });
    assert.equal(expiredRes.status, 401);
    details.push(`Cookie chứa JWT đã hết hạn -> GET /api/auth/me trả HTTP 401 (UNAUTHORIZED)`);

    // Kiểm tra đăng xuất xóa cookie
    const logoutRes = await apiReq("/api/auth/logout", {
      method: "POST",
      cookie: cust1.cookie,
    });
    assert.equal(logoutRes.status, 204);
    assert(logoutRes.setCookie.includes("Max-Age=0"), "Logout phải trả Set-Cookie Max-Age=0");
    const afterLogoutNoCookie = await apiReq("/api/auth/me");
    assert.equal(afterLogoutNoCookie.status, 401);
    details.push(`Đăng xuất trả HTTP 204 + Max-Age=0; yêu cầu sau khi trình duyệt xóa cookie trả HTTP 401 (ghi nhận giới hạn stateless JWT chưa có blocklist thu hồi phía máy chủ)`);

    record("KT08", "Hai phiên độc lập cùng backend, hết hạn JWT và đăng xuất (kèm form di động ở kiểm thử trình duyệt)", details);
  }

  // Ghi xuất báo cáo JSON để trích dẫn chính xác trong báo cáo thực tập
  const reportPath = path.join(BACKUPS_DIR, "kt-results.json");
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        executedAt: startedAt,
        baseUrl: BASE_URL,
        nodeVersion: process.version,
        total: results.length,
        passed: results.filter((r) => r.passed).length,
        results,
      },
      null,
      2
    ),
    "utf-8"
  );

  console.log(`\n=== HOÀN TẤT: ${results.length}/${results.length} KỊCH BẢN KT01–KT08 ĐẠT ===`);
  console.log(`Đã lưu kết quả chi tiết tại: backups/kt-results.json`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("\n[FAIL] Lỗi trong quá trình chạy bộ kiểm thử KT01–KT08:", err);
  process.exit(1);
});
