"""Data models for the research collaboration feature."""

from __future__ import annotations

import time
from typing import Any, Literal

from pydantic import BaseModel, Field

RequestStatus = Literal["pending", "accepted", "declined"]
SyncMode = Literal["realtime", "async"]
ItemType = Literal["knowledge_base", "research_report", "mastery_path"]
NotificationType = Literal[
    "connect_request",
    "connect_accepted",
    "item_shared",
    "dashboard_updated",
]


class CollaborationRequest(BaseModel):
    """A mutual connect request between two users."""

    id: str
    from_user_id: str
    from_username: str
    to_user_id: str
    to_username: str
    status: RequestStatus = "pending"
    message: str = ""
    created_at: float = Field(default_factory=time.time)
    responded_at: float | None = None


class Collaboration(BaseModel):
    """An active collaboration between two connected users."""

    id: str
    user_a_id: str
    user_a_username: str
    user_b_id: str
    user_b_username: str
    created_at: float = Field(default_factory=time.time)
    # Per-user sync preference: {"user_id": "realtime" | "async"}
    sync_preferences: dict[str, SyncMode] = Field(default_factory=dict)

    def partner_id(self, user_id: str) -> str:
        return self.user_b_id if user_id == self.user_a_id else self.user_a_id

    def partner_username(self, user_id: str) -> str:
        return self.user_b_username if user_id == self.user_a_id else self.user_a_username


class SharedItem(BaseModel):
    """A specific item shared within a collaboration."""

    id: str
    collaboration_id: str
    shared_by_user_id: str
    item_type: ItemType
    item_id: str
    item_name: str
    shared_at: float = Field(default_factory=time.time)
    revoked: bool = False
    metadata: dict[str, Any] = Field(default_factory=dict)


class CollaborationNotification(BaseModel):
    """An in-app notification for collaboration events."""

    id: str
    user_id: str
    type: NotificationType
    title: str
    body: str
    read: bool = False
    created_at: float = Field(default_factory=time.time)
    metadata: dict[str, Any] = Field(default_factory=dict)


class LearningDashboard(BaseModel):
    """Aggregate learning stats visible to collaborators."""

    user_id: str
    username: str
    avatar: str = ""
    overall_mastery_pct: float = 0.0
    topics_studied: int = 0
    total_time_minutes: float = 0.0
    active_paths: int = 0
    completed_paths: int = 0
    recent_activity: list[dict[str, Any]] = Field(default_factory=list)
    module_breakdown: list[dict[str, Any]] = Field(default_factory=list)
    last_active_at: float | None = None
