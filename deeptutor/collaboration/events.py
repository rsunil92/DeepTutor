"""WebSocket event definitions and per-user pub/sub hub for real-time collaboration sync."""

from __future__ import annotations

import asyncio
import threading
from typing import Any, Literal

EventType = Literal[
    "collaboration:request",
    "collaboration:accepted",
    "collaboration:item_shared",
    "collaboration:notification",
]

_LOCK = threading.Lock()
_SUBSCRIBERS: dict[str, set[asyncio.Queue[dict[str, Any]]]] = {}


def collaboration_event(event_type: EventType, data: dict[str, Any]) -> dict[str, Any]:
    """Build a WebSocket event payload for collaboration updates."""
    return {
        "type": event_type,
        "data": data,
    }


def subscribe(user_id: str) -> asyncio.Queue[dict[str, Any]]:
    """Register a subscriber queue for ``user_id``."""
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=128)
    with _LOCK:
        _SUBSCRIBERS.setdefault(user_id, set()).add(queue)
    return queue


def unsubscribe(user_id: str, queue: asyncio.Queue[dict[str, Any]]) -> None:
    """Remove a subscriber queue for ``user_id``."""
    with _LOCK:
        queues = _SUBSCRIBERS.get(user_id)
        if not queues:
            return
        queues.discard(queue)
        if not queues:
            _SUBSCRIBERS.pop(user_id, None)


def publish_to_user(user_id: str, event_type: EventType, data: dict[str, Any]) -> None:
    """Push a real-time collaboration event to all connected clients for ``user_id``."""
    payload = collaboration_event(event_type, data)
    with _LOCK:
        queues = list(_SUBSCRIBERS.get(user_id, ()))
    for queue in queues:
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:
            try:
                queue.get_nowait()
                queue.put_nowait(payload)
            except Exception:
                pass
