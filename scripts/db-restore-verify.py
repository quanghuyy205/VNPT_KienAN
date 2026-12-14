"""
VNPT HelpDesk — Phục hồi bản sao lưu SQLite vào tệp độc lập và kiểm chứng toàn vẹn.
Không ghi đè trực tiếp dữ liệu làm việc trừ khi chỉ định đích riêng.
Kiểm tra: PRAGMA integrity_check, PRAGMA foreign_key_check, số bản ghi và mẫu dữ liệu (ẩn password_hash).
"""
import argparse
import datetime
import glob
import json
import os
import sqlite3
import sys

sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SOURCE = os.path.join(ROOT_DIR, "prisma", "dev.db")
DEFAULT_BACKUP_DIR = os.path.join(ROOT_DIR, "backups")


def find_latest_backup(backup_dir: str) -> str:
    candidates = sorted(glob.glob(os.path.join(backup_dir, "dev-backup-*.db")))
    if not candidates:
        raise FileNotFoundError(f"Chưa có tệp sao lưu nào trong {backup_dir}. Hãy chạy npm run db:backup trước.")
    return candidates[-1]


def run_restore_verify(backup_path: str, restore_path: str, reference_path: str | None = None) -> dict:
    if not os.path.exists(backup_path):
        raise FileNotFoundError(f"Không tìm thấy tệp sao lưu: {backup_path}")

    os.makedirs(os.path.dirname(restore_path), exist_ok=True)
    if os.path.exists(restore_path):
        os.remove(restore_path)

    # Phục hồi bằng SQLite Online Backup API sang tệp riêng
    src = sqlite3.connect(backup_path, timeout=10.0)
    dst = sqlite3.connect(restore_path)
    try:
        src.backup(dst)
        dst.commit()
    finally:
        dst.close()
        src.close()

    conn = sqlite3.connect(restore_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        integrity = [r[0] for r in conn.execute("PRAGMA integrity_check;").fetchall()]
        fk_violations = [dict(r) for r in conn.execute("PRAGMA foreign_key_check;").fetchall()]

        counts = {}
        for table in ("users", "tickets", "ticket_events"):
            counts[table] = conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]

        sample_users = [
            {
                "id": r["id"],
                "full_name": r["full_name"],
                "email": r["email"],
                "role": r["role"],
                "password_hash": "***MASKED***",
            }
            for r in conn.execute("SELECT id, full_name, email, role FROM users ORDER BY id ASC").fetchall()
        ]

        sample_tickets = [
            dict(r)
            for r in conn.execute(
                "SELECT id, code, status, priority, category, version FROM tickets ORDER BY id ASC LIMIT 5"
            ).fetchall()
        ]

        ref_match = None
        if reference_path and os.path.exists(reference_path):
            ref_conn = sqlite3.connect(reference_path)
            try:
                ref_counts = {
                    t: ref_conn.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
                    for t in ("users", "tickets", "ticket_events")
                }
                ref_match = ref_counts == counts
            finally:
                ref_conn.close()
    finally:
        conn.close()

    return {
        "timestamp": datetime.datetime.now().isoformat(timespec="seconds"),
        "backupFile": os.path.relpath(backup_path, ROOT_DIR).replace("\\", "/"),
        "restoredFile": os.path.relpath(restore_path, ROOT_DIR).replace("\\", "/"),
        "integrityCheck": integrity,
        "foreignKeyViolations": len(fk_violations),
        "tableCounts": counts,
        "matchesReferenceCounts": ref_match,
        "sampleUsers": sample_users,
        "sampleTickets": sample_tickets,
        "passed": integrity == ["ok"] and len(fk_violations) == 0 and (ref_match in (True, None)),
    }


def main():
    parser = argparse.ArgumentParser(description="Phục hồi và kiểm chứng CSDL SQLite sang tệp riêng")
    parser.add_argument("--backup", default=None, help="Đường dẫn tệp sao lưu nguồn")
    parser.add_argument("--restore-to", default=None, help="Đường dẫn tệp phục hồi tách biệt")
    parser.add_argument("--reference", default=DEFAULT_SOURCE, help="CSDL gốc để đối chiếu số bản ghi")
    args = parser.parse_args()

    backup_path = args.backup or find_latest_backup(DEFAULT_BACKUP_DIR)
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    restore_path = args.restore_to or os.path.join(DEFAULT_BACKUP_DIR, f"restored-verify-{ts}.db")

    result = run_restore_verify(backup_path, restore_path, args.reference)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result["passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
