"""
VNPT HelpDesk — Kiểm toán lược đồ SQLite, ràng buộc CHECK/FK, EXPLAIN QUERY PLAN và đối chiếu thống kê SQL.
Xuất kết quả kiểm chứng thực tế từ prisma/dev.db (không lộ password_hash).
"""
import argparse
import datetime
import json
import os
import shutil
import sqlite3
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB = os.path.join(ROOT_DIR, "prisma", "dev.db")


def test_db_constraints_on_temp_copy(db_path: str) -> dict:
    """Kiểm chứng CHECK constraint và ON DELETE RESTRICT trên bản sao tạm (không chạm DB chính)."""
    tmp_dir = tempfile.mkdtemp(prefix="vnpt_audit_")
    tmp_db = os.path.join(tmp_dir, "audit_copy.db")
    try:
        shutil.copy2(db_path, tmp_db)
        conn = sqlite3.connect(tmp_db)
        conn.execute("PRAGMA foreign_keys = ON;")
        checks = {}

        # 1. Thử chèn role không hợp lệ -> phải bị CHECK chặn
        try:
            conn.execute(
                "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                ("Bad Role", "bad@test.local", "x", "SUPERADMIN"),
            )
            checks["rejectInvalidRoleCheck"] = {"blocked": False, "error": None}
        except sqlite3.IntegrityError as e:
            checks["rejectInvalidRoleCheck"] = {"blocked": True, "error": str(e)}

        # 2. Thử chèn status không hợp lệ -> phải bị CHECK chặn
        try:
            conn.execute(
                """INSERT INTO tickets (code, customer_id, title, description, category, priority, status, updated_at)
                   VALUES ('TK-999999', 4, 'Test invalid status', 'Mo ta dai hon muoi ky tu', 'INTERNET', 'NORMAL', 'CANCELLED', CURRENT_TIMESTAMP)"""
            )
            checks["rejectInvalidStatusCheck"] = {"blocked": False, "error": None}
        except sqlite3.IntegrityError as e:
            checks["rejectInvalidStatusCheck"] = {"blocked": True, "error": str(e)}

        # 3. Thử xóa cứng một phiếu đã có ticket_events -> phải bị ON DELETE RESTRICT chặn
        try:
            conn.execute("DELETE FROM tickets WHERE id = 1")
            checks["rejectHardDeleteTicketWithEvents"] = {"blocked": False, "error": None}
        except sqlite3.IntegrityError as e:
            checks["rejectHardDeleteTicketWithEvents"] = {"blocked": True, "error": str(e)}

        conn.close()
        return checks
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_audit(db_path: str) -> dict:
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Không tìm thấy tệp CSDL: {db_path}")

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        journal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        fk_enabled = conn.execute("PRAGMA foreign_keys;").fetchone()[0]
        integrity = [r[0] for r in conn.execute("PRAGMA integrity_check;").fetchall()]
        fk_check = [dict(r) for r in conn.execute("PRAGMA foreign_key_check;").fetchall()]

        ddl_rows = [
            {"type": r["type"], "name": r["name"], "tbl_name": r["tbl_name"], "sql": r["sql"]}
            for r in conn.execute(
                """SELECT type, name, tbl_name, sql FROM sqlite_master
                   WHERE type IN ('table', 'index')
                     AND name NOT LIKE 'sqlite_%'
                     AND name != '_prisma_migrations'
                   ORDER BY type DESC, name ASC"""
            ).fetchall()
            if r["sql"]
        ]

        # EXPLAIN QUERY PLAN cho 4 truy vấn trọng tâm
        eqp_queries = {
            "customer_scope_tickets": (
                "SELECT id, code, status FROM tickets WHERE customer_id = ? ORDER BY created_at DESC, id DESC",
                (4,),
            ),
            "technician_scope_tickets": (
                "SELECT id, code, status FROM tickets WHERE technician_id = ? ORDER BY created_at DESC, id DESC",
                (2,),
            ),
            "admin_filter_by_status": (
                "SELECT id, code, status FROM tickets WHERE status = ? ORDER BY created_at DESC, id DESC",
                ("CLOSED",),
            ),
            "ticket_timeline_events": (
                "SELECT id, event_type, from_status, to_status FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC, id ASC",
                (9,),
            ),
        }
        query_plans = {}
        for key, (sql, params) in eqp_queries.items():
            plan_rows = conn.execute(f"EXPLAIN QUERY PLAN {sql}", params).fetchall()
            query_plans[key] = {
                "sql": sql,
                "plan": [r["detail"] for r in plan_rows],
            }

        # Đối chiếu SQL COUNT / GROUP BY cho từng vai trò
        role_summaries = {}
        users = conn.execute("SELECT id, email, role FROM users ORDER BY id ASC").fetchall()
        statuses = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]
        for u in users:
            by_status = {s: 0 for s in statuses}
            if u["role"] == "ADMIN":
                rows = conn.execute("SELECT status, COUNT(*) AS cnt FROM tickets GROUP BY status").fetchall()
            elif u["role"] == "TECHNICIAN":
                rows = conn.execute(
                    "SELECT status, COUNT(*) AS cnt FROM tickets WHERE technician_id = ? GROUP BY status",
                    (u["id"],),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT status, COUNT(*) AS cnt FROM tickets WHERE customer_id = ? GROUP BY status",
                    (u["id"],),
                ).fetchall()
            total = 0
            for r in rows:
                by_status[r["status"]] = r["cnt"]
                total += r["cnt"]
            role_summaries[u["email"]] = {
                "role": u["role"],
                "total": total,
                "byStatus": by_status,
            }

        counts = {
            t: conn.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
            for t in ("users", "tickets", "ticket_events")
        }
    finally:
        conn.close()

    constraint_tests = test_db_constraints_on_temp_copy(db_path)

    return {
        "timestamp": datetime.datetime.now().isoformat(timespec="seconds"),
        "database": os.path.relpath(db_path, ROOT_DIR).replace("\\", "/"),
        "sqliteVersion": sqlite3.sqlite_version,
        "journalMode": journal_mode,
        "foreignKeysPragma": fk_enabled,
        "integrityCheck": integrity,
        "foreignKeyViolations": len(fk_check),
        "tableCounts": counts,
        "constraintTests": constraint_tests,
        "explainQueryPlans": query_plans,
        "sqlDashboardSummaries": role_summaries,
        "schemaDdl": ddl_rows,
    }


def main():
    parser = argparse.ArgumentParser(description="Kiểm toán CSDL SQLite cho VNPT HelpDesk")
    parser.add_argument("--db", default=DEFAULT_DB, help="Đường dẫn tệp SQLite")
    args = parser.parse_args()

    result = run_audit(args.db)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    all_constraints_ok = all(v["blocked"] for v in result["constraintTests"].values())
    if result["integrityCheck"] != ["ok"] or result["foreignKeyViolations"] != 0 or not all_constraints_ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
