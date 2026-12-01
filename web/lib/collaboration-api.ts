import { apiFetch, apiUrl } from "@/shared/api/client";

export type SyncMode = "realtime" | "async";
export type ItemType = "knowledge_base" | "research_report" | "mastery_path";
export type RequestStatus = "pending" | "accepted" | "declined";
export type NotificationType =
  | "connect_request"
  | "connect_accepted"
  | "item_shared"
  | "dashboard_updated";

export interface ConnectableUser {
  id: string;
  username: string;
  avatar: string;
  role: string;
}

export interface CollaborationRequest {
  id: string;
  from_user_id: string;
  from_username: string;
  to_user_id: string;
  to_username: string;
  status: RequestStatus;
  message: string;
  created_at: number;
  responded_at: number | null;
}

export interface Collaboration {
  id: string;
  user_a_id: string;
  user_a_username: string;
  user_b_id: string;
  user_b_username: string;
  created_at: number;
  sync_preferences: Record<string, SyncMode>;
}

export interface SharedItem {
  id: string;
  collaboration_id: string;
  shared_by_user_id: string;
  item_type: ItemType;
  item_id: string;
  item_name: string;
  shared_at: number;
  revoked: boolean;
  metadata?: Record<string, unknown>;
}

export interface SharedItemPreview {
  id: string;
  item_type: ItemType;
  item_name: string;
  shared_by: string;
  content?: string;
  mastery_pct?: number;
  stage?: string;
  modules?: Array<{ name: string; objective?: string; points?: string[] }>;
  files?: Array<{ name: string; size: number }>;
}

export interface CollaborationNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  created_at: number;
  metadata: Record<string, unknown>;
}

export interface ModuleBreakdown {
  path_name: string;
  mastery_pct: number;
  stage: string;
  modules: number;
}

export interface LearningDashboard {
  user_id: string;
  username: string;
  avatar: string;
  overall_mastery_pct: number;
  topics_studied: number;
  total_time_minutes: number;
  active_paths: number;
  completed_paths: number;
  recent_activity: Array<Record<string, unknown>>;
  module_breakdown: ModuleBreakdown[];
  last_active_at: number | null;
}

async function readJsonOrThrow<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string; message?: string };
      detail = body.detail || body.message || detail;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export async function listConnectableUsers(): Promise<ConnectableUser[]> {
  const res = await apiFetch(apiUrl("/api/collaboration/users"));
  return readJsonOrThrow<ConnectableUser[]>(res);
}

export async function listRequests(): Promise<{
  sent: CollaborationRequest[];
  received: CollaborationRequest[];
}> {
  const res = await apiFetch(apiUrl("/api/collaboration/requests"));
  return readJsonOrThrow(res);
}

export async function sendConnectRequest(
  toUserId: string,
  message = "",
): Promise<CollaborationRequest> {
  const res = await apiFetch(apiUrl("/api/collaboration/requests"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to_user_id: toUserId, message }),
  });
  return readJsonOrThrow<CollaborationRequest>(res);
}

export async function acceptConnectRequest(
  requestId: string,
): Promise<Collaboration> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/requests/${encodeURIComponent(requestId)}/accept`),
    { method: "POST" },
  );
  return readJsonOrThrow<Collaboration>(res);
}

export async function declineConnectRequest(
  requestId: string,
): Promise<CollaborationRequest> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/requests/${encodeURIComponent(requestId)}/decline`),
    { method: "POST" },
  );
  return readJsonOrThrow<CollaborationRequest>(res);
}

export async function listCollaborations(): Promise<Collaboration[]> {
  const res = await apiFetch(apiUrl("/api/collaboration"));
  return readJsonOrThrow<Collaboration[]>(res);
}

export async function removeCollaboration(collabId: string): Promise<void> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/${encodeURIComponent(collabId)}`),
    { method: "DELETE" },
  );
  await readJsonOrThrow(res);
}

export async function shareItem(
  collabId: string,
  payload: {
    item_type: ItemType;
    item_id: string;
    item_name: string;
    metadata?: Record<string, unknown>;
  },
): Promise<SharedItem> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/${encodeURIComponent(collabId)}/share`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return readJsonOrThrow<SharedItem>(res);
}

export async function revokeSharedItem(
  collabId: string,
  itemId: string,
): Promise<void> {
  const res = await apiFetch(
    apiUrl(
      `/api/collaboration/${encodeURIComponent(collabId)}/share/${encodeURIComponent(itemId)}`,
    ),
    { method: "DELETE" },
  );
  await readJsonOrThrow(res);
}

export async function listSharedItems(collabId: string): Promise<SharedItem[]> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/${encodeURIComponent(collabId)}/shared`),
  );
  return readJsonOrThrow<SharedItem[]>(res);
}

export async function previewSharedItem(
  collabId: string,
  itemId: string,
): Promise<SharedItemPreview> {
  const res = await apiFetch(
    apiUrl(
      `/api/collaboration/${encodeURIComponent(collabId)}/shared/${encodeURIComponent(itemId)}/preview`,
    ),
  );
  return readJsonOrThrow<SharedItemPreview>(res);
}

export async function getCollaboratorDashboard(
  collabId: string,
): Promise<LearningDashboard> {
  const res = await apiFetch(
    apiUrl(`/api/collaboration/${encodeURIComponent(collabId)}/dashboard`),
  );
  return readJsonOrThrow<LearningDashboard>(res);
}

export async function setSyncPreference(
  mode: SyncMode,
): Promise<{ mode: SyncMode; updated_collaborations: number }> {
  const res = await apiFetch(apiUrl("/api/collaboration/sync-preference"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  return readJsonOrThrow(res);
}

export async function listNotifications(): Promise<{
  notifications: CollaborationNotification[];
  unread_count: number;
}> {
  const res = await apiFetch(apiUrl("/api/collaboration/notifications"));
  return readJsonOrThrow(res);
}

export async function markNotificationRead(
  notificationId: string,
): Promise<void> {
  const res = await apiFetch(
    apiUrl(
      `/api/collaboration/notifications/${encodeURIComponent(notificationId)}/read`,
    ),
    { method: "PUT" },
  );
  await readJsonOrThrow(res);
}

export async function markAllNotificationsRead(): Promise<{
  marked_read: number;
}> {
  const res = await apiFetch(
    apiUrl("/api/collaboration/notifications/read-all"),
    { method: "PUT" },
  );
  return readJsonOrThrow(res);
}
