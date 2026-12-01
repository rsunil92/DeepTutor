"""API router for research collaboration."""

from __future__ import annotations

import asyncio
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from deeptutor.api.routers.auth import reset_current_user, ws_auth_failed, ws_require_auth
from deeptutor.collaboration import events, service
from deeptutor.collaboration.models import SyncMode
from deeptutor.multi_user.context import get_current_user

router = APIRouter()


# ---------------------------------------------------------------------------
# Request / response schemas
# ---------------------------------------------------------------------------


class SendRequestPayload(BaseModel):
    to_user_id: str = Field(min_length=1, max_length=128)
    message: str = Field(default="", max_length=500)


class ShareItemPayload(BaseModel):
    item_type: Literal["knowledge_base", "research_report", "mastery_path"]
    item_id: str = Field(min_length=1, max_length=256)
    item_name: str = Field(min_length=1, max_length=256)
    metadata: dict[str, Any] = Field(default_factory=dict)


class SyncPreferencePayload(BaseModel):
    mode: SyncMode


# ---------------------------------------------------------------------------
# User discovery
# ---------------------------------------------------------------------------


@router.get("/users")
async def list_users() -> list[dict[str, Any]]:
    """List all registered users available for collaboration."""
    user = get_current_user()
    return service.list_connectable_users(user.id)


# ---------------------------------------------------------------------------
# Connect requests
# ---------------------------------------------------------------------------


@router.post("/requests")
async def send_request(body: SendRequestPayload) -> dict[str, Any]:
    user = get_current_user()
    try:
        req = service.send_request(
            from_user_id=user.id,
            from_username=user.username,
            to_user_id=body.to_user_id,
            message=body.message,
        )
        return req.model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/requests")
async def list_requests() -> dict[str, Any]:
    user = get_current_user()
    return service.list_my_requests(user.id)


@router.post("/requests/{request_id}/accept")
async def accept_request(request_id: str) -> dict[str, Any]:
    user = get_current_user()
    try:
        collab = service.accept_request(request_id, user.id)
        return collab.model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.post("/requests/{request_id}/decline")
async def decline_request(request_id: str) -> dict[str, Any]:
    user = get_current_user()
    try:
        req = service.decline_request(request_id, user.id)
        return req.model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Active collaborations
# ---------------------------------------------------------------------------


@router.get("")
@router.get("/", include_in_schema=False)
async def list_collaborations() -> list[dict[str, Any]]:
    user = get_current_user()
    return service.list_my_collaborations(user.id)


@router.delete("/{collab_id}")
async def remove_collaboration(collab_id: str) -> dict[str, str]:
    user = get_current_user()
    try:
        service.remove_collaboration(collab_id, user.id)
        return {"status": "removed"}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Sharing items
# ---------------------------------------------------------------------------


@router.post("/{collab_id}/share")
async def share_item(collab_id: str, body: ShareItemPayload) -> dict[str, Any]:
    user = get_current_user()
    try:
        item = service.share_item(
            collab_id=collab_id,
            user_id=user.id,
            item_type=body.item_type,
            item_id=body.item_id,
            item_name=body.item_name,
            metadata=body.metadata,
        )
        return item.model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.delete("/{collab_id}/share/{item_id}")
async def revoke_shared_item(collab_id: str, item_id: str) -> dict[str, str]:
    user = get_current_user()
    try:
        service.revoke_item(collab_id, item_id, user.id)
        return {"status": "revoked"}
    except (ValueError, PermissionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{collab_id}/shared")
async def list_shared_items(collab_id: str) -> list[dict[str, Any]]:
    user = get_current_user()
    try:
        return service.list_shared(collab_id, user.id)
    except (ValueError, PermissionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{collab_id}/shared/{item_id}/preview")
async def preview_shared_item(collab_id: str, item_id: str) -> dict[str, Any]:
    user = get_current_user()
    try:
        return service.get_shared_item_preview(collab_id, item_id, user.id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Collaborator dashboard
# ---------------------------------------------------------------------------


@router.get("/{collab_id}/dashboard")
async def collaborator_dashboard(collab_id: str) -> dict[str, Any]:
    user = get_current_user()
    try:
        dashboard = service.get_collaborator_dashboard(collab_id, user.id)
        return dashboard.model_dump()
    except (ValueError, PermissionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Sync preference
# ---------------------------------------------------------------------------


@router.put("/sync-preference")
async def set_sync_preference(body: SyncPreferencePayload) -> dict[str, Any]:
    user = get_current_user()
    count = service.set_sync_preference(user.id, body.mode)
    return {"mode": body.mode, "updated_collaborations": count}


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


@router.get("/notifications")
async def list_notifications() -> dict[str, Any]:
    user = get_current_user()
    notifications = service.get_notifications(user.id)
    unread = service.unread_count(user.id)
    return {"notifications": notifications, "unread_count": unread}


@router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str) -> dict[str, str]:
    user = get_current_user()
    if service.mark_read(user.id, notification_id):
        return {"status": "read"}
    raise HTTPException(status_code=404, detail="Notification not found.")


@router.put("/notifications/read-all")
async def mark_all_read() -> dict[str, Any]:
    user = get_current_user()
    count = service.mark_all_read(user.id)
    return {"marked_read": count}


# ---------------------------------------------------------------------------
# Real-time WebSocket stream
# ---------------------------------------------------------------------------


@router.websocket("/ws")
async def collaboration_ws(ws: WebSocket) -> None:
    """Push real-time collaboration notifications and events to the signed-in user."""
    user_token = await ws_require_auth(ws)
    if user_token is ws_auth_failed:
        return
    await ws.accept()
    user = get_current_user()
    queue = events.subscribe(user.id)
    try:
        while True:
            try:
                payload = await asyncio.wait_for(queue.get(), timeout=25.0)
                await ws.send_json(payload)
            except asyncio.TimeoutError:
                await ws.send_json({"type": "ping"})
    except WebSocketDisconnect:
        pass
    finally:
        events.unsubscribe(user.id, queue)
        reset_current_user(user_token)
