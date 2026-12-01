"""End-to-end API tests for Research Collaboration and Learner Settings access."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from deeptutor.api.routers import collaboration as collab_router
from deeptutor.collaboration import service, store
from deeptutor.multi_user.models import CurrentUser, UserScope


@pytest.fixture()
def collab_app(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    collab_dir = tmp_path / "collaboration"
    monkeypatch.setattr(store, "COLLAB_DIR", collab_dir)
    monkeypatch.setattr(store, "REQUESTS_FILE", collab_dir / "requests.json")
    monkeypatch.setattr(store, "COLLABORATIONS_FILE", collab_dir / "collaborations.json")
    monkeypatch.setattr(store, "SHARED_ITEMS_FILE", collab_dir / "shared_items.json")
    monkeypatch.setattr(store, "NOTIFICATIONS_DIR", collab_dir / "notifications")

    alice_root = tmp_path / "users" / "u_alice"
    bob_root = tmp_path / "users" / "u_bob"
    alice_root.mkdir(parents=True)
    bob_root.mkdir(parents=True)

    fake_users = [
        {"id": "u_alice", "username": "alice", "avatar": "", "role": "user", "disabled": False, "preset": "standard"},
        {"id": "u_bob", "username": "bob", "avatar": "", "role": "user", "disabled": False, "preset": "standard"},
    ]
    monkeypatch.setattr(service, "list_user_info", lambda: fake_users)
    monkeypatch.setattr(
        service,
        "get_user_by_id",
        lambda uid: next(((u["username"], u) for u in fake_users if u["id"] == uid), None),
    )

    active_user = {
        "user": CurrentUser(
            id="u_alice",
            username="alice",
            role="user",
            scope=UserScope(kind="user", user_id="u_alice", root=alice_root),
        )
    }
    monkeypatch.setattr(collab_router, "get_current_user", lambda: active_user["user"])

    app = FastAPI()
    app.include_router(collab_router.router, prefix="/api/collaboration")

    def switch_user(uid: str) -> None:
        if uid == "u_alice":
            active_user["user"] = CurrentUser(
                id="u_alice",
                username="alice",
                role="user",
                scope=UserScope(kind="user", user_id="u_alice", root=alice_root),
            )
        else:
            active_user["user"] = CurrentUser(
                id="u_bob",
                username="bob",
                role="user",
                scope=UserScope(kind="user", user_id="u_bob", root=bob_root),
            )

    return SimpleNamespace(
        client=TestClient(app),
        switch_user=switch_user,
        alice_root=alice_root,
        bob_root=bob_root,
    )


def test_e2e_mutual_connect_flow(collab_app):
    # 1. Alice discovers Bob
    users = collab_app.client.get("/api/collaboration/users").json()
    assert [u["username"] for u in users] == ["bob"]

    # 2. Alice sends a connect request
    req_resp = collab_app.client.post(
        "/api/collaboration/requests",
        json={"to_user_id": "u_bob", "message": "Let's collaborate!"},
    )
    assert req_resp.status_code == 200
    req_id = req_resp.json()["id"]

    # 3. Bob sees the notification and accepts
    collab_app.switch_user("u_bob")
    notifs = collab_app.client.get("/api/collaboration/notifications").json()
    assert notifs["unread_count"] == 1
    assert notifs["notifications"][0]["type"] == "connect_request"

    acc_resp = collab_app.client.post(f"/api/collaboration/requests/{req_id}/accept")
    assert acc_resp.status_code == 200
    collab_id = acc_resp.json()["id"]

    # 4. Both Alice and Bob see the active collaboration
    bob_collabs = collab_app.client.get("/api/collaboration").json()
    assert len(bob_collabs) == 1
    collab_app.switch_user("u_alice")
    alice_collabs = collab_app.client.get("/api/collaboration").json()
    assert len(alice_collabs) == 1
    assert alice_collabs[0]["id"] == collab_id


def test_e2e_collaborator_dashboard_reads_learning_store(collab_app, monkeypatch):
    req_id = collab_app.client.post(
        "/api/collaboration/requests", json={"to_user_id": "u_bob"}
    ).json()["id"]
    collab_app.switch_user("u_bob")
    collab_id = collab_app.client.post(f"/api/collaboration/requests/{req_id}/accept").json()["id"]

    fake_snapshot = (
        SimpleNamespace(
            name="Linear Algebra",
            mastery_levels={"kp1": 0.8, "kp2": 0.6},
            current_stage=SimpleNamespace(value="practice"),
            modules=[SimpleNamespace(name="Vectors")],
            quiz_attempts=[1, 2],
            updated_at=1700000000.0,
        ),
        SimpleNamespace(path_id="la-1", name="Linear Algebra"),
        2,
        None,
    )
    monkeypatch.setattr(
        service,
        "_learning_store_for_user",
        lambda uid: SimpleNamespace(list_topic_snapshots=lambda status="active": [fake_snapshot])
        if uid == "u_bob"
        else None,
    )

    collab_app.switch_user("u_alice")
    dash = collab_app.client.get(f"/api/collaboration/{collab_id}/dashboard").json()
    assert dash["overall_mastery_pct"] == 70.0
    assert dash["topics_studied"] == 1
    assert dash["active_paths"] == 1
    assert dash["completed_paths"] == 0
    assert dash["total_time_minutes"] == 14.0
    assert dash["module_breakdown"][0]["path_name"] == "Linear Algebra"


def test_e2e_share_preview_and_revoke(collab_app, monkeypatch):
    req_id = collab_app.client.post(
        "/api/collaboration/requests", json={"to_user_id": "u_bob"}
    ).json()["id"]
    collab_app.switch_user("u_bob")
    collab_id = collab_app.client.post(f"/api/collaboration/requests/{req_id}/accept").json()["id"]

    # Alice shares a research report with content
    collab_app.switch_user("u_alice")
    shared = collab_app.client.post(
        f"/api/collaboration/{collab_id}/share",
        json={
            "item_type": "research_report",
            "item_id": "rep-1",
            "item_name": "Attention Mechanisms",
            "metadata": {"content": "## Summary\nSelf-attention scales quadratically."},
        },
    ).json()

    # Bob previews it
    collab_app.switch_user("u_bob")
    preview = collab_app.client.get(
        f"/api/collaboration/{collab_id}/shared/{shared['id']}/preview"
    ).json()
    assert preview["item_name"] == "Attention Mechanisms"
    assert "Self-attention" in preview["content"]

    # Alice revokes it
    collab_app.switch_user("u_alice")
    rev = collab_app.client.delete(f"/api/collaboration/{collab_id}/share/{shared['id']}")
    assert rev.status_code == 200
    assert collab_app.client.get(f"/api/collaboration/{collab_id}/shared").json() == []


def test_e2e_sync_preference_and_remove_collaboration(collab_app):
    req_id = collab_app.client.post(
        "/api/collaboration/requests", json={"to_user_id": "u_bob"}
    ).json()["id"]
    collab_app.switch_user("u_bob")
    collab_id = collab_app.client.post(f"/api/collaboration/requests/{req_id}/accept").json()["id"]

    pref = collab_app.client.put(
        "/api/collaboration/sync-preference", json={"mode": "realtime"}
    ).json()
    assert pref == {"mode": "realtime", "updated_collaborations": 1}

    rem = collab_app.client.delete(f"/api/collaboration/{collab_id}")
    assert rem.status_code == 200
    assert collab_app.client.get("/api/collaboration").json() == []


def test_e2e_learner_can_read_redacted_settings():
    from deeptutor.api.routers.auth import _PERSONAL_PAGE_ROUTES

    assert ("GET", "/api/settings") in _PERSONAL_PAGE_ROUTES
