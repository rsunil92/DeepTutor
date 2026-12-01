"""Business logic for research collaboration."""

from __future__ import annotations

import logging
import time
from uuid import uuid4

from deeptutor.multi_user.identity import get_user_by_id, list_user_info
from deeptutor.multi_user.models import UserRecord

from . import events, store
from .models import (
    Collaboration,
    CollaborationNotification,
    CollaborationRequest,
    LearningDashboard,
    SharedItem,
    SyncMode,
)

logger = logging.getLogger(__name__)


def _uid() -> str:
    return uuid4().hex


def _user_record(user_id: str) -> UserRecord | None:
    info = get_user_by_id(user_id)
    if info is None:
        return None
    if isinstance(info, UserRecord):
        return info
    if isinstance(info, tuple) and len(info) == 2:
        username, record = info
        data = record if isinstance(record, dict) else {}
        return UserRecord(
            id=str(data.get("id") or user_id),
            username=str(username),
            role=data.get("role", "user"),
            created_at=str(data.get("created_at") or ""),
            disabled=bool(data.get("disabled", False)),
            avatar=str(data.get("avatar") or ""),
            preset=data.get("preset", "standard"),
        )
    if isinstance(info, dict):
        return UserRecord(
            id=str(info.get("id") or user_id),
            username=str(info.get("username") or ""),
            role=info.get("role", "user"),
            created_at=str(info.get("created_at") or ""),
            disabled=bool(info.get("disabled", False)),
            avatar=str(info.get("avatar") or ""),
            preset=info.get("preset", "standard"),
        )
    return None


# ---------------------------------------------------------------------------
# User discovery
# ---------------------------------------------------------------------------


def list_connectable_users(current_user_id: str) -> list[dict]:
    """Return all registered users except the caller."""
    all_users = list_user_info()
    return [
        {
            "id": u.get("id", ""),
            "username": u.get("username", ""),
            "avatar": u.get("avatar", ""),
            "role": u.get("role", "user"),
        }
        for u in all_users
        if u.get("id") != current_user_id and not u.get("disabled")
    ]


# ---------------------------------------------------------------------------
# Connect requests
# ---------------------------------------------------------------------------


def send_request(
    from_user_id: str,
    from_username: str,
    to_user_id: str,
    message: str = "",
) -> CollaborationRequest:
    """Send a collaboration connect request."""
    target = _user_record(to_user_id)
    if target is None:
        raise ValueError("Target user not found.")
    if from_user_id == to_user_id:
        raise ValueError("Cannot send a request to yourself.")
    if store.collaboration_exists(from_user_id, to_user_id):
        raise ValueError("You are already collaborating with this user.")
    if store.pending_request_exists(from_user_id, to_user_id):
        raise ValueError("A pending request already exists.")

    request = CollaborationRequest(
        id=_uid(),
        from_user_id=from_user_id,
        from_username=from_username,
        to_user_id=to_user_id,
        to_username=target.username,
        message=message,
    )
    store.save_request(request)

    # Notify the recipient.
    _notify(
        user_id=to_user_id,
        type_="connect_request",
        title="New collaboration request",
        body=f"{from_username} wants to collaborate with you.",
        metadata={"request_id": request.id, "from_user_id": from_user_id},
    )
    return request


def accept_request(request_id: str, user_id: str) -> Collaboration:
    """Accept a pending request and create a collaboration."""
    request = store.get_request(request_id)
    if request is None:
        raise ValueError("Request not found.")
    if request.to_user_id != user_id:
        raise PermissionError("Only the recipient can accept a request.")
    if request.status != "pending":
        raise ValueError(f"Request is already {request.status}.")

    request.status = "accepted"
    request.responded_at = time.time()
    store.save_request(request)

    collab = Collaboration(
        id=_uid(),
        user_a_id=request.from_user_id,
        user_a_username=request.from_username,
        user_b_id=request.to_user_id,
        user_b_username=request.to_username,
        sync_preferences={
            request.from_user_id: "async",
            request.to_user_id: "async",
        },
    )
    store.save_collaboration(collab)

    # Notify the sender.
    _notify(
        user_id=request.from_user_id,
        type_="connect_accepted",
        title="Collaboration accepted",
        body=f"{request.to_username} accepted your collaboration request.",
        metadata={"collaboration_id": collab.id, "partner_user_id": request.to_user_id},
    )
    return collab


def decline_request(request_id: str, user_id: str) -> CollaborationRequest:
    """Decline a pending request."""
    request = store.get_request(request_id)
    if request is None:
        raise ValueError("Request not found.")
    if request.to_user_id != user_id:
        raise PermissionError("Only the recipient can decline a request.")
    if request.status != "pending":
        raise ValueError(f"Request is already {request.status}.")

    request.status = "declined"
    request.responded_at = time.time()
    store.save_request(request)
    return request


def list_my_requests(user_id: str) -> dict:
    """Return sent and received pending requests."""
    all_requests = store.list_requests(user_id)
    return {
        "sent": [r.model_dump() for r in all_requests if r.from_user_id == user_id and r.status == "pending"],
        "received": [r.model_dump() for r in all_requests if r.to_user_id == user_id and r.status == "pending"],
    }


# ---------------------------------------------------------------------------
# Collaborations
# ---------------------------------------------------------------------------


def list_my_collaborations(user_id: str) -> list[dict]:
    collabs = store.list_collaborations(user_id)
    return [c.model_dump() for c in collabs]


def remove_collaboration(collab_id: str, user_id: str) -> bool:
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")
    return store.delete_collaboration(collab_id)


def set_sync_preference(user_id: str, mode: SyncMode) -> int:
    """Set the user's sync preference across all collaborations."""
    collabs = store.list_collaborations(user_id)
    count = 0
    for collab in collabs:
        collab.sync_preferences[user_id] = mode
        store.save_collaboration(collab)
        count += 1
    return count


# ---------------------------------------------------------------------------
# Sharing items
# ---------------------------------------------------------------------------


def share_item(
    collab_id: str,
    user_id: str,
    item_type: str,
    item_id: str,
    item_name: str,
    metadata: dict | None = None,
) -> SharedItem:
    """Share a KB, research report, or mastery path with a collaborator."""
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")

    item = SharedItem(
        id=_uid(),
        collaboration_id=collab_id,
        shared_by_user_id=user_id,
        item_type=item_type,
        item_id=item_id,
        item_name=item_name,
        metadata=metadata or {},
    )
    store.save_shared_item(item)

    # Notify the partner.
    partner_id = collab.partner_id(user_id)
    sharer_name = collab.user_a_username if user_id == collab.user_a_id else collab.user_b_username
    type_label = item_type.replace("_", " ")
    _notify(
        user_id=partner_id,
        type_="item_shared",
        title=f"New shared {type_label}",
        body=f"{sharer_name} shared \"{item_name}\" with you.",
        metadata={
            "collaboration_id": collab_id,
            "shared_item_id": item.id,
            "item_type": item_type,
            "item_id": item_id,
        },
    )
    return item


def revoke_item(collab_id: str, item_id: str, user_id: str) -> bool:
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")
    return store.revoke_shared_item(item_id)


def list_shared(collab_id: str, user_id: str) -> list[dict]:
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")
    return [i.model_dump() for i in store.list_shared_items(collab_id)]


# ---------------------------------------------------------------------------
# Learning dashboard
# ---------------------------------------------------------------------------


def get_collaborator_dashboard(collab_id: str, user_id: str) -> LearningDashboard:
    """Build the learning dashboard for the partner in a collaboration."""
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")

    partner_id = collab.partner_id(user_id)
    partner_name = collab.partner_username(user_id)

    # Collect mastery path stats for the partner.
    dashboard = _build_dashboard(partner_id, partner_name)
    return dashboard


def _learning_store_for_user(user_id: str):
    """Return a LearningStore for ``user_id`` if their learning workspace exists."""
    from deeptutor.learning.migration import prepare_mastery_v2_root
    from deeptutor.learning.storage import LearningStore
    from deeptutor.multi_user.paths import get_path_service_for_scope, scope_for_user

    user_info = _user_record(user_id)
    is_admin = bool(user_info and user_info.role == "admin")
    scope = scope_for_user(user_id, is_admin=is_admin)
    path_service = get_path_service_for_scope(scope)
    learning_root = path_service.get_workspace_dir() / "learning"
    if not learning_root.exists():
        return None
    v2_root = prepare_mastery_v2_root(learning_root)
    return LearningStore(root=v2_root)


def get_shared_item_preview(collab_id: str, item_id: str, user_id: str) -> dict:
    """Return a read-only preview of a shared item from the sharer's workspace."""
    collab = store.get_collaboration(collab_id)
    if collab is None:
        raise ValueError("Collaboration not found.")
    if user_id not in (collab.user_a_id, collab.user_b_id):
        raise PermissionError("You are not part of this collaboration.")

    shared_items = store.list_shared_items(collab_id)
    item = next((i for i in shared_items if i.id == item_id), None)
    if item is None:
        raise ValueError("Shared item not found.")

    sharer_id = item.shared_by_user_id
    sharer_info = _user_record(sharer_id)
    is_sharer_admin = bool(sharer_info and sharer_info.role == "admin")

    if item.item_type == "research_report":
        return {
            "id": item.id,
            "item_type": item.item_type,
            "item_name": item.item_name,
            "shared_by": sharer_info.username if sharer_info else sharer_id,
            "content": str(item.metadata.get("content") or ""),
        }

    if item.item_type == "mastery_path":
        modules_out: list[dict] = []
        mastery_pct = 0.0
        stage = ""
        try:
            learning_store = _learning_store_for_user(sharer_id)
            if learning_store is not None:
                for progress, topic, _sessions, _interaction in learning_store.list_topic_snapshots(status="active"):
                    if topic.path_id == item.item_id or progress.name == item.item_name:
                        vals = list(progress.mastery_levels.values())
                        mastery_pct = round((sum(vals) / len(vals) * 100) if vals else 0.0, 1)
                        stage = str(getattr(progress.current_stage, "value", progress.current_stage))
                        for mod in progress.modules:
                            modules_out.append({
                                "name": mod.name,
                                "objective": mod.objective,
                                "points": [kp.name for kp in mod.knowledge_points],
                            })
                        break
        except Exception:
            logger.debug("Could not preview shared mastery path %s", item.item_id, exc_info=True)
        return {
            "id": item.id,
            "item_type": item.item_type,
            "item_name": item.item_name,
            "shared_by": sharer_info.username if sharer_info else sharer_id,
            "mastery_pct": mastery_pct,
            "stage": stage,
            "modules": modules_out,
        }

    # knowledge_base: list files from the sharer's KB directory
    files_out: list[dict] = []
    try:
        from deeptutor.multi_user.paths import get_path_service_for_scope, scope_for_user

        scope = scope_for_user(sharer_id, is_admin=is_sharer_admin)
        path_service = get_path_service_for_scope(scope)
        kb_dir = path_service.get_kb_base_dir() / item.item_id
        raw_dir = kb_dir / "raw"
        target_dir = raw_dir if raw_dir.is_dir() else kb_dir
        if target_dir.is_dir():
            for p in sorted(target_dir.rglob("*")):
                if p.is_file() and not p.name.startswith("."):
                    files_out.append({
                        "name": str(p.relative_to(target_dir)),
                        "size": p.stat().st_size,
                    })
    except Exception:
        logger.debug("Could not preview shared KB %s", item.item_id, exc_info=True)

    return {
        "id": item.id,
        "item_type": item.item_type,
        "item_name": item.item_name,
        "shared_by": sharer_info.username if sharer_info else sharer_id,
        "files": files_out,
    }


def _build_dashboard(user_id: str, username: str) -> LearningDashboard:
    """Aggregate learning data from mastery paths for a user."""
    snapshots = []
    try:
        learning_store = _learning_store_for_user(user_id)
        if learning_store is not None:
            snapshots = learning_store.list_topic_snapshots(status="active")
    except Exception:
        logger.debug("Could not load mastery paths for user %s", user_id, exc_info=True)

    total_mastery = 0.0
    total_paths = 0
    completed = 0
    total_time = 0.0
    last_active: float | None = None
    module_breakdown = []
    recent_activity = []

    for progress, topic, session_count, _interaction in snapshots:
        try:
            total_paths += 1
            mastery_vals = list(progress.mastery_levels.values())
            path_mastery = sum(mastery_vals) / len(mastery_vals) if mastery_vals else 0.0
            total_mastery += path_mastery

            stage_val = str(getattr(progress.current_stage, "value", progress.current_stage))
            if stage_val == "completed":
                completed += 1

            # Estimate study time from quiz attempts (~2 min per attempt) + sessions (~5 min per session)
            attempts = getattr(progress, "quiz_attempts", []) or []
            total_time += len(attempts) * 2.0 + max(0, session_count) * 5.0

            updated_at = float(getattr(progress, "updated_at", 0.0) or 0.0)
            if updated_at and (last_active is None or updated_at > last_active):
                last_active = updated_at

            path_name = getattr(progress, "name", "") or getattr(topic, "name", "") or topic.path_id
            module_breakdown.append({
                "path_name": path_name,
                "mastery_pct": round(path_mastery * 100, 1),
                "stage": stage_val,
                "modules": len(getattr(progress, "modules", [])),
            })
            recent_activity.append({
                "path_name": path_name,
                "stage": stage_val,
                "updated_at": updated_at,
            })
        except Exception:
            continue

    avatar = ""
    try:
        user_info = _user_record(user_id)
        if user_info:
            avatar = user_info.avatar
    except Exception:
        pass

    return LearningDashboard(
        user_id=user_id,
        username=username,
        avatar=avatar,
        overall_mastery_pct=round((total_mastery / total_paths * 100) if total_paths else 0, 1),
        topics_studied=total_paths,
        total_time_minutes=round(total_time, 1),
        active_paths=total_paths - completed,
        completed_paths=completed,
        module_breakdown=module_breakdown,
        recent_activity=recent_activity[:10],
        last_active_at=last_active or time.time(),
    )


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------


def _notify(
    user_id: str,
    type_: str,
    title: str,
    body: str,
    metadata: dict | None = None,
) -> None:
    notification = CollaborationNotification(
        id=_uid(),
        user_id=user_id,
        type=type_,
        title=title,
        body=body,
        metadata=metadata or {},
    )
    store.save_notification(notification)
    event_map = {
        "connect_request": "collaboration:request",
        "connect_accepted": "collaboration:accepted",
        "item_shared": "collaboration:item_shared",
    }
    event_type = event_map.get(type_, "collaboration:notification")
    events.publish_to_user(user_id, event_type, notification.model_dump())


def get_notifications(user_id: str) -> list[dict]:
    return [n.model_dump() for n in store.list_notifications(user_id)]


def mark_read(user_id: str, notification_id: str) -> bool:
    return store.mark_notification_read(user_id, notification_id)


def mark_all_read(user_id: str) -> int:
    return store.mark_all_notifications_read(user_id)


def unread_count(user_id: str) -> int:
    return store.unread_notification_count(user_id)
