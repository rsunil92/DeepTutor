"""Thread-safe JSON file store for collaboration data."""

from __future__ import annotations

import json
import logging
import threading
import time
from pathlib import Path
from typing import Any

from deeptutor.multi_user.paths import SYSTEM_ROOT
from deeptutor.services.file_io import atomic_write_text

from .models import (
    Collaboration,
    CollaborationNotification,
    CollaborationRequest,
    SharedItem,
)

logger = logging.getLogger(__name__)

COLLAB_DIR = SYSTEM_ROOT / "collaboration"
REQUESTS_FILE = COLLAB_DIR / "requests.json"
COLLABORATIONS_FILE = COLLAB_DIR / "collaborations.json"
SHARED_ITEMS_FILE = COLLAB_DIR / "shared_items.json"
NOTIFICATIONS_DIR = COLLAB_DIR / "notifications"

_WRITE_LOCK = threading.Lock()

# Auto-prune notifications older than 30 days.
_NOTIFICATION_TTL_SECONDS = 30 * 24 * 60 * 60


def _ensure_dirs() -> None:
    COLLAB_DIR.mkdir(parents=True, exist_ok=True)
    NOTIFICATIONS_DIR.mkdir(parents=True, exist_ok=True)


def _read_json(path: Path) -> list[dict[str, Any]]:
    try:
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []
    except Exception as exc:
        logger.warning("Failed to read %s: %s", path, exc)
    return []


def _write_json(path: Path, data: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_text(path, json.dumps(data, indent=2, ensure_ascii=False))


# ---------------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------------


def list_requests(user_id: str | None = None) -> list[CollaborationRequest]:
    records = _read_json(REQUESTS_FILE)
    requests = [CollaborationRequest(**r) for r in records]
    if user_id:
        requests = [
            r
            for r in requests
            if r.from_user_id == user_id or r.to_user_id == user_id
        ]
    return requests


def get_request(request_id: str) -> CollaborationRequest | None:
    for record in _read_json(REQUESTS_FILE):
        if record.get("id") == request_id:
            return CollaborationRequest(**record)
    return None


def save_request(request: CollaborationRequest) -> None:
    _ensure_dirs()
    with _WRITE_LOCK:
        records = _read_json(REQUESTS_FILE)
        # Upsert by id.
        records = [r for r in records if r.get("id") != request.id]
        records.append(request.model_dump())
        _write_json(REQUESTS_FILE, records)


def pending_request_exists(from_user_id: str, to_user_id: str) -> bool:
    for record in _read_json(REQUESTS_FILE):
        if (
            record.get("from_user_id") == from_user_id
            and record.get("to_user_id") == to_user_id
            and record.get("status") == "pending"
        ):
            return True
    return False


# ---------------------------------------------------------------------------
# Collaborations
# ---------------------------------------------------------------------------


def list_collaborations(user_id: str | None = None) -> list[Collaboration]:
    records = _read_json(COLLABORATIONS_FILE)
    collabs = [Collaboration(**r) for r in records]
    if user_id:
        collabs = [
            c
            for c in collabs
            if c.user_a_id == user_id or c.user_b_id == user_id
        ]
    return collabs


def get_collaboration(collab_id: str) -> Collaboration | None:
    for record in _read_json(COLLABORATIONS_FILE):
        if record.get("id") == collab_id:
            return Collaboration(**record)
    return None


def collaboration_exists(user_a_id: str, user_b_id: str) -> bool:
    for record in _read_json(COLLABORATIONS_FILE):
        ids = {record.get("user_a_id"), record.get("user_b_id")}
        if user_a_id in ids and user_b_id in ids:
            return True
    return False


def save_collaboration(collab: Collaboration) -> None:
    _ensure_dirs()
    with _WRITE_LOCK:
        records = _read_json(COLLABORATIONS_FILE)
        records = [r for r in records if r.get("id") != collab.id]
        records.append(collab.model_dump())
        _write_json(COLLABORATIONS_FILE, records)


def delete_collaboration(collab_id: str) -> bool:
    with _WRITE_LOCK:
        records = _read_json(COLLABORATIONS_FILE)
        filtered = [r for r in records if r.get("id") != collab_id]
        if len(filtered) == len(records):
            return False
        _write_json(COLLABORATIONS_FILE, filtered)
        # Also revoke all shared items for this collaboration.
        items = _read_json(SHARED_ITEMS_FILE)
        items = [i for i in items if i.get("collaboration_id") != collab_id]
        _write_json(SHARED_ITEMS_FILE, items)
    return True


# ---------------------------------------------------------------------------
# Shared items
# ---------------------------------------------------------------------------


def list_shared_items(collaboration_id: str) -> list[SharedItem]:
    records = _read_json(SHARED_ITEMS_FILE)
    return [
        SharedItem(**r)
        for r in records
        if r.get("collaboration_id") == collaboration_id and not r.get("revoked")
    ]


def save_shared_item(item: SharedItem) -> None:
    _ensure_dirs()
    with _WRITE_LOCK:
        records = _read_json(SHARED_ITEMS_FILE)
        records = [r for r in records if r.get("id") != item.id]
        records.append(item.model_dump())
        _write_json(SHARED_ITEMS_FILE, records)


def revoke_shared_item(item_id: str) -> bool:
    with _WRITE_LOCK:
        records = _read_json(SHARED_ITEMS_FILE)
        for record in records:
            if record.get("id") == item_id:
                record["revoked"] = True
                _write_json(SHARED_ITEMS_FILE, records)
                return True
    return False


# ---------------------------------------------------------------------------
# Notifications (per-user files)
# ---------------------------------------------------------------------------


def _notification_file(user_id: str) -> Path:
    return NOTIFICATIONS_DIR / f"{user_id}.json"


def list_notifications(user_id: str) -> list[CollaborationNotification]:
    records = _read_json(_notification_file(user_id))
    cutoff = time.time() - _NOTIFICATION_TTL_SECONDS
    return [
        CollaborationNotification(**r)
        for r in records
        if r.get("created_at", 0) > cutoff
    ]


def save_notification(notification: CollaborationNotification) -> None:
    _ensure_dirs()
    path = _notification_file(notification.user_id)
    with _WRITE_LOCK:
        records = _read_json(path)
        records.append(notification.model_dump())
        # Prune old notifications while writing.
        cutoff = time.time() - _NOTIFICATION_TTL_SECONDS
        records = [r for r in records if r.get("created_at", 0) > cutoff]
        _write_json(path, records)


def mark_notification_read(user_id: str, notification_id: str) -> bool:
    path = _notification_file(user_id)
    with _WRITE_LOCK:
        records = _read_json(path)
        for record in records:
            if record.get("id") == notification_id:
                record["read"] = True
                _write_json(path, records)
                return True
    return False


def mark_all_notifications_read(user_id: str) -> int:
    path = _notification_file(user_id)
    count = 0
    with _WRITE_LOCK:
        records = _read_json(path)
        for record in records:
            if not record.get("read"):
                record["read"] = True
                count += 1
        if count:
            _write_json(path, records)
    return count


def unread_notification_count(user_id: str) -> int:
    records = _read_json(_notification_file(user_id))
    return sum(1 for r in records if not r.get("read"))
