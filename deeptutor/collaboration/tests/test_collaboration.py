"""Unit tests for the research collaboration service and store."""

from __future__ import annotations

from pathlib import Path
import pytest

from deeptutor.collaboration import events, service, store


@pytest.fixture()
def isolated_collab_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    collab_dir = tmp_path / "collaboration"
    monkeypatch.setattr(store, "COLLAB_DIR", collab_dir)
    monkeypatch.setattr(store, "REQUESTS_FILE", collab_dir / "requests.json")
    monkeypatch.setattr(store, "COLLABORATIONS_FILE", collab_dir / "collaborations.json")
    monkeypatch.setattr(store, "SHARED_ITEMS_FILE", collab_dir / "shared_items.json")
    monkeypatch.setattr(store, "NOTIFICATIONS_DIR", collab_dir / "notifications")

    fake_users = [
        {"id": "u_alice", "username": "alice", "avatar": "", "role": "user", "disabled": False},
        {"id": "u_bob", "username": "bob", "avatar": "", "role": "user", "disabled": False},
        {"id": "u_carol", "username": "carol", "avatar": "", "role": "user", "disabled": True},
    ]
    monkeypatch.setattr(service, "list_user_info", lambda: fake_users)
    monkeypatch.setattr(
        service,
        "get_user_by_id",
        lambda uid: next(
            ((u["username"], u) for u in fake_users if u["id"] == uid),
            None,
        ),
    )
    return collab_dir


def test_user_discovery_excludes_self_and_disabled(isolated_collab_dir):
    users = service.list_connectable_users("u_alice")
    assert [u["id"] for u in users] == ["u_bob"]


def test_mutual_connect_flow_and_notifications(isolated_collab_dir):
    req = service.send_request("u_alice", "alice", "u_bob", "Study ML together?")
    assert req.status == "pending"

    bob_notifs = service.get_notifications("u_bob")
    assert len(bob_notifs) == 1
    assert bob_notifs[0]["type"] == "connect_request"
    assert service.unread_count("u_bob") == 1

    # Bob accepts
    collab = service.accept_request(req.id, "u_bob")
    assert collab.user_a_id == "u_alice"
    assert collab.user_b_id == "u_bob"

    alice_notifs = service.get_notifications("u_alice")
    assert len(alice_notifs) == 1
    assert alice_notifs[0]["type"] == "connect_accepted"

    # Mark read
    assert service.mark_read("u_alice", alice_notifs[0]["id"]) is True
    assert service.unread_count("u_alice") == 0


def test_decline_request_and_permission_checks(isolated_collab_dir):
    req = service.send_request("u_alice", "alice", "u_bob")
    with pytest.raises(PermissionError):
        service.accept_request(req.id, "u_alice")
    declined = service.decline_request(req.id, "u_bob")
    assert declined.status == "declined"


def test_share_revoke_and_sync_preference(isolated_collab_dir):
    req = service.send_request("u_alice", "alice", "u_bob")
    collab = service.accept_request(req.id, "u_bob")

    # Sync preference per user
    updated = service.set_sync_preference("u_alice", "realtime")
    assert updated == 1
    collabs = service.list_my_collaborations("u_alice")
    assert collabs[0]["sync_preferences"]["u_alice"] == "realtime"
    assert collabs[0]["sync_preferences"]["u_bob"] == "async"

    # Share and revoke item
    item = service.share_item(
        collab.id, "u_alice", "knowledge_base", "kb-ml", "ML Papers"
    )
    shared = service.list_shared(collab.id, "u_bob")
    assert len(shared) == 1
    assert shared[0]["item_name"] == "ML Papers"

    assert service.revoke_item(collab.id, item.id, "u_alice") is True
    assert service.list_shared(collab.id, "u_bob") == []


def test_realtime_event_pubsub(isolated_collab_dir):
    q = events.subscribe("u_bob")
    try:
        service.send_request("u_alice", "alice", "u_bob")
        evt = q.get_nowait()
        assert evt["type"] == "collaboration:request"
        assert evt["data"]["user_id"] == "u_bob"
    finally:
        events.unsubscribe("u_bob", q)
