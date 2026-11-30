"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, Send, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  inputClass,
  selectClass,
  SettingSection,
  SettingsPageHeader,
} from "@/components/settings/shared";
import Button from "@/components/ui/Button";
import { CollaboratorCard } from "@/components/collaboration/CollaboratorCard";
import { ConnectRequestCard } from "@/components/collaboration/ConnectRequestCard";
import { fetchAuthStatus } from "@/lib/auth";
import { resolveWsUrl } from "@/shared/api/client";
import {
  acceptConnectRequest,
  declineConnectRequest,
  listCollaborations,
  listConnectableUsers,
  listRequests,
  removeCollaboration,
  sendConnectRequest,
  setSyncPreference,
  type Collaboration,
  type CollaborationRequest,
  type ConnectableUser,
  type SyncMode,
} from "@/lib/collaboration-api";

export default function CollaborationSettingsPage() {
  const { t } = useTranslation();
  const [currentUserId, setCurrentUserId] = useState("");
  const [users, setUsers] = useState<ConnectableUser[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<CollaborationRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<CollaborationRequest[]>([]);
  const [collaborations, setCollaborations] = useState<Collaboration[]>([]);
  const [syncMode, setSyncMode] = useState<SyncMode>("async");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [requestMessage, setRequestMessage] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedCollabId, setExpandedCollabId] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("collab");
    if (param) setExpandedCollabId(param);
  }, []);

  const loadAll = useCallback(async (clearNotice = false) => {
    setError("");
    if (clearNotice) setNotice("");
    try {
      const [auth, userList, reqs, collabs] = await Promise.all([
        fetchAuthStatus(),
        listConnectableUsers(),
        listRequests(),
        listCollaborations(),
      ]);
      const uid = auth?.user_id || "";
      setCurrentUserId(uid);
      setUsers(userList);
      setReceivedRequests(reqs.received);
      setSentRequests(reqs.sent);
      setCollaborations(collabs);
      if (collabs.length > 0 && uid) {
        const pref = collabs[0].sync_preferences?.[uid];
        if (pref === "realtime" || pref === "async") {
          setSyncMode(pref);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Unable to load collaboration data."),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Auto-sync via WebSocket (+ fallback poll) when user chooses real-time mode
  useEffect(() => {
    if (syncMode !== "realtime") return;
    const timer = setInterval(() => {
      void loadAll();
    }, 10_000);

    let socket: WebSocket | null = null;
    let cancelled = false;
    if (typeof window !== "undefined") {
      void resolveWsUrl("/api/collaboration/ws")
        .then((path) => {
          if (cancelled) return;
          const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
          const target = path.startsWith("ws")
            ? path
            : `${proto}//${window.location.host}${path}`;
          socket = new WebSocket(target);
          socket.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data as string) as { type?: string };
              if (msg.type?.startsWith("collaboration:")) {
                void loadAll();
              }
            } catch {
              // ignore
            }
          };
        })
        .catch(() => {
          // fallback to 10s poll
        });
    }

    return () => {
      cancelled = true;
      clearInterval(timer);
      socket?.close();
    };
  }, [syncMode, loadAll]);

  const connectedOrPendingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of collaborations) {
      ids.add(c.user_a_id === currentUserId ? c.user_b_id : c.user_a_id);
    }
    for (const r of sentRequests) ids.add(r.to_user_id);
    for (const r of receivedRequests) ids.add(r.from_user_id);
    return ids;
  }, [collaborations, currentUserId, receivedRequests, sentRequests]);

  const availableUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => !connectedOrPendingIds.has(u.id))
      .filter((u) => !q || u.username.toLowerCase().includes(q));
  }, [users, connectedOrPendingIds, searchQuery]);

  // Auto-select when search narrows down to a single matching user
  useEffect(() => {
    if (searchQuery.trim() && availableUsers.length === 1) {
      setSelectedUserId(availableUsers[0].id);
    }
  }, [searchQuery, availableUsers]);

  const handleSyncChange = async (mode: SyncMode) => {
    setSyncMode(mode);
    setError("");
    try {
      await setSyncPreference(mode);
      setNotice(
        mode === "realtime"
          ? t("Sync mode set to real-time.")
          : t("Sync mode set to async."),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to update sync mode."),
      );
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendConnectRequest(selectedUserId, requestMessage.trim());
      setSelectedUserId("");
      setRequestMessage("");
      setNotice(t("Collaboration request sent."));
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to send request."),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (requestId: string) => {
    setBusy(true);
    setError("");
    try {
      await acceptConnectRequest(requestId);
      setNotice(t("Collaboration request accepted."));
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to accept request."),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async (requestId: string) => {
    setBusy(true);
    setError("");
    try {
      await declineConnectRequest(requestId);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to decline request."),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (collabId: string) => {
    setBusy(true);
    setError("");
    try {
      await removeCollaboration(collabId);
      setCollaborations((prev) => prev.filter((c) => c.id !== collabId));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Failed to remove collaboration."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title={t("Collaboration")}
        description={t(
          "Connect with other registered users, share research and knowledge bases, and track learning progression together.",
        )}
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void loadAll(true)}
            disabled={loading}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t("Refresh")}
          </Button>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-[13px] text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-[13px] text-emerald-700 dark:text-emerald-400"
        >
          {notice}
        </div>
      ) : null}

      {/* Sync preference */}
      <SettingSection
        title={t("Sync preference")}
        description={t(
          "Choose whether collaborator updates refresh automatically in real time or only when you refresh.",
        )}
      >
        <div className="flex flex-wrap gap-3 py-2">
          {(["realtime", "async"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={syncMode === mode}
              onClick={() => void handleSyncChange(mode)}
              className={`rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors ${
                syncMode === mode
                  ? "border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] text-[var(--primary)]"
                  : "border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              {mode === "realtime" ? t("Real-time") : t("Async (manual)")}
            </button>
          ))}
        </div>
      </SettingSection>

      {/* Pending requests */}
      {receivedRequests.length > 0 || sentRequests.length > 0 ? (
        <SettingSection
          title={t("Pending requests ({{count}})", {
            count: receivedRequests.length + sentRequests.length,
          })}
        >
          <div className="space-y-2.5 py-2">
            {receivedRequests.map((req) => (
              <ConnectRequestCard
                key={req.id}
                request={req}
                direction="received"
                busy={busy}
                onAccept={(id) => void handleAccept(id)}
                onDecline={(id) => void handleDecline(id)}
              />
            ))}
            {sentRequests.map((req) => (
              <ConnectRequestCard
                key={req.id}
                request={req}
                direction="sent"
              />
            ))}
          </div>
        </SettingSection>
      ) : null}

      {/* Connect with users */}
      <SettingSection
        title={t("Connect with researchers")}
        description={t(
          "Send a mutual collaboration request to another user on this server.",
        )}
      >
        <form
          onSubmit={(e) => void handleSendRequest(e)}
          className="space-y-3 py-2"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--muted-foreground)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={t("Search users by username")}
              placeholder={t("Search users by username…")}
              className={`${inputClass} pl-9`}
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              aria-label={t("Select a user to connect")}
              className={`${selectClass} flex-1`}
            >
              <option value="">
                {availableUsers.length === 0
                  ? t("No available users to connect")
                  : t("Select a user…")}
              </option>
              {availableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={requestMessage}
              onChange={(e) => setRequestMessage(e.target.value)}
              aria-label={t("Optional connection note")}
              placeholder={t("Optional note…")}
              className={`${inputClass} flex-1`}
            />

            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!selectedUserId || busy}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("Send request")}
            </Button>
          </div>
        </form>
      </SettingSection>

      {/* Active collaborations */}
      <SettingSection
        title={t("My collaborators ({{count}})", {
          count: collaborations.length,
        })}
      >
        <div className="space-y-3 py-2">
          {loading ? (
            <p className="text-[13px] text-[var(--muted-foreground)]">
              {t("Loading collaborators…")}
            </p>
          ) : collaborations.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-[13px] text-[var(--muted-foreground)]">
              <Users className="h-4 w-4 shrink-0" />
              {t(
                "No collaborators yet. Send a connect request above to start collaborating.",
              )}
            </div>
          ) : (
            collaborations.map((collab) => (
              <CollaboratorCard
                key={collab.id}
                collaboration={collab}
                currentUserId={currentUserId}
                defaultExpanded={collab.id === expandedCollabId}
                onRemove={(id) => void handleRemove(id)}
              />
            ))
          )}
        </div>
      </SettingSection>
    </div>
  );
}
