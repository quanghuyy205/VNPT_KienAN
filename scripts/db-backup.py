"""
VNPT HelpDesk — Sao lưu nhất quán CSDL SQLite bằng SQLite Online Backup API.
Sử dụng sqlite3.Connection.backup() để sao lưu an toàn cả khi CSDL đang bật WAL.
Không công khai thư mục backups/ lên kho mã nguồn (.gitignore đã loại trừ).
"""
import argparse
import datetime
import hashlib
import json
import os
import sqlite3
import sys

sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SOURCE = os.path.join(ROOT_DIR, "prisma", "dev.db")
DEFAULT_BACKUP_DIR = os.path.join(ROOT_DIR, "backups")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def run_backup(source_path: str, backup_dir: str, output_name: str | None = None) -> dict:
    if not os.path.exists(source_path):
        raise FileNotFoundError(f"Không tìm thấy tệp CSDL nguồn: {source_path}")

    os.makedirs(backup_dir, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = output_name or f"dev-backup-{ts}.db"
    target_path = os.path.join(backup_dir, filename)

    src_conn = sqlite3.connect(source_path, timeout=10.0)
    dst_conn = sqlite3.connect(target_path)
    try:
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        dst_conn.close()
        src_conn.close()

    # Kiểm tra tính toàn vẹn bản sao lưu ngay sau khi tạo
    verify_conn = sqlite3.connect(target_path)
    try:
        verify_conn.execute("PRAGMA foreign_keys = ON;")
        integrity = verify_conn.execute("PRAGMA integrity_check;").fetchall()
        fk_violations = verify_conn.execute("PRAGMA foreign_key_check;").fetchall()
        counts = {}
        for table in ("users", "tickets", "ticket_events"):
            counts[table] = verify_conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
    finally:
        verify_conn.close()

    result = {
        "timestamp": datetime.datetime.now().isoformat(timespec="seconds"),
        "source": os.path.relpath(source_path, ROOT_DIR).replace("\\", "/"),
        "backupFile": os.path.relpath(target_path, ROOT_DIR).replace("\\", "/"),
        "sizeBytes": os.path.getsize(target_path),
        "sha256": sha256_file(target_path),
        "integrityCheck": [r[0] for r in integrity],
        "foreignKeyViolations": len(fk_violations),
        "tableCounts": counts,
    }
    return result


def main():
    parser = argparse.ArgumentParser(description="Sao lưu nhất quán SQLite cho VNPT HelpDesk")
    parser.add_argument("--source", default=DEFAULT_SOURCE, help="Đường dẫn tệp SQLite nguồn")
    parser.add_argument("--backup-dir", default=DEFAULT_BACKUP_DIR, help="Thư mục lưu bản sao")
    parser.add_argument("--output", default=None, help="Tên tệp sao lưu tùy chọn")
    args = parser.parse_args()

    result = run_backup(args.source, args.backup_dir, args.output)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if result["integrityCheck"] != ["ok"] or result["foreignKeyViolations"] != 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
