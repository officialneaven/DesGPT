"""SQLite session management for brochure generator.

Each brochure generation task creates a session that tracks:
- Input parameters (description, paper_size, language, provider)
- Reference images metadata
- Design analysis (structured JSON)
- Page plan (JSON)
- Generated HTML output
- Status and timing
"""

import json
import os
import shutil
import sqlite3
from datetime import datetime
from typing import Optional

SESSIONS_DIR = os.path.join(os.path.dirname(__file__), "sessions")
DB_PATH = os.path.join(SESSIONS_DIR, "brochure.db")


def _get_conn() -> sqlite3.Connection:
    """Get a database connection with row_factory for dict-like access."""
    os.makedirs(SESSIONS_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    """Create sessions table if it doesn't exist."""
    conn = _get_conn()
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL DEFAULT 'created',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                completed_at TEXT,

                -- Input params
                description TEXT,
                paper_size TEXT DEFAULT 'a4-portrait',
                width_mm INTEGER,
                height_mm INTEGER,
                language TEXT DEFAULT 'en',
                provider TEXT DEFAULT 'openai',
                model TEXT,

                -- Reference images
                image_count INTEGER DEFAULT 0,

                -- Design analysis (structured JSON string)
                design_analysis TEXT,

                -- Planning output (JSON string)
                page_plan TEXT,

                -- Generation output
                total_pages INTEGER,
                generation_duration_ms INTEGER,

                -- Error tracking
                error_message TEXT,
                current_phase TEXT
            )
        """)
        conn.commit()
    finally:
        conn.close()


def create_session(session_id: str, params: dict) -> dict:
    """Create a new session record.

    params can include: description, paper_size, width_mm, height_mm,
    language, provider, model, image_count
    """
    now = datetime.now().isoformat()
    conn = _get_conn()
    try:
        conn.execute(
            """INSERT INTO sessions (id, status, created_at, updated_at,
               description, paper_size, width_mm, height_mm,
               language, provider, model, image_count)
               VALUES (?, 'created', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                session_id, now, now,
                params.get("description"),
                params.get("paper_size", "a4-portrait"),
                params.get("width_mm"),
                params.get("height_mm"),
                params.get("language", "en"),
                params.get("provider", "openai"),
                params.get("model"),
                params.get("image_count", 0),
            ),
        )
        conn.commit()
        return get_session(session_id, conn=conn)
    finally:
        conn.close()


def update_session(session_id: str, **fields) -> None:
    """Update one or more fields on a session.

    Automatically updates `updated_at`. If status='completed' or status='error',
    also sets `completed_at`.
    """
    if not fields:
        return

    fields["updated_at"] = datetime.now().isoformat()

    if fields.get("status") in ("completed", "error") and "completed_at" not in fields:
        fields["completed_at"] = fields["updated_at"]

    # Serialize dict/list fields to JSON strings
    for key in ("design_analysis", "page_plan"):
        if key in fields and not isinstance(fields[key], str):
            fields[key] = json.dumps(fields[key], ensure_ascii=False)

    set_clause = ", ".join(f"{k} = ?" for k in fields)
    values = list(fields.values()) + [session_id]

    conn = _get_conn()
    try:
        conn.execute(f"UPDATE sessions SET {set_clause} WHERE id = ?", values)
        conn.commit()
    finally:
        conn.close()


def get_session(session_id: str, conn: Optional[sqlite3.Connection] = None) -> Optional[dict]:
    """Get a session by ID. Returns None if not found."""
    own_conn = conn is None
    if own_conn:
        conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if not row:
            return None
        result = dict(row)
        # Parse JSON fields
        for key in ("design_analysis", "page_plan"):
            if result.get(key):
                try:
                    result[key] = json.loads(result[key])
                except (json.JSONDecodeError, TypeError):
                    pass
        return result
    finally:
        if own_conn:
            conn.close()


def list_sessions(limit: int = 50, offset: int = 0) -> list[dict]:
    """List sessions ordered by creation time (newest first).

    Returns lightweight records without html_content or large JSON fields.
    """
    conn = _get_conn()
    try:
        rows = conn.execute(
            """SELECT id, status, created_at, updated_at, completed_at,
                      paper_size, language, provider, model,
                      image_count, total_pages, generation_duration_ms,
                      error_message, current_phase
               FROM sessions
               ORDER BY created_at DESC
               LIMIT ? OFFSET ?""",
            (limit, offset),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def delete_session(session_id: str) -> bool:
    """Delete a session record and its files."""
    conn = _get_conn()
    try:
        cursor = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        conn.commit()
        deleted = cursor.rowcount > 0
    finally:
        conn.close()

    # Remove session directory
    session_dir = os.path.join(SESSIONS_DIR, session_id)
    if os.path.exists(session_dir):
        shutil.rmtree(session_dir)
        return True

    return deleted


def get_session_dir(session_id: str) -> str:
    """Get the filesystem path for a session's data directory."""
    return os.path.join(SESSIONS_DIR, session_id)
