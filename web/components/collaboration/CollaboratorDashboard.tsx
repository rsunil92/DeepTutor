"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import {
  getCollaboratorDashboard,
  listSharedItems,
  revokeSharedItem,
  type LearningDashboard,
  type SharedItem,
} from "@/lib/collaboration-api";

interface CollaboratorDashboardProps {
  collaborationId: string;
  currentUserId: string;
  refreshTick?: number;
}

export function CollaboratorDashboard({
  collaborationId,
  currentUserId,
  refreshTick = 0,
}: CollaboratorDashboardProps) {
  const { t } = useTranslation();
  const [dashboard, setDashboard] = useState<LearningDashboard | null>(null);
  const [sharedItems, setSharedItems] = useState<SharedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [dash, items] = await Promise.all([
        getCollaboratorDashboard(collaborationId),
        listSharedItems(collaborationId),
      ]);
      setDashboard(dash);
      setSharedItems(items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to load dashboard."),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collaborationId, refreshTick]);

  const handleRevoke = async (itemId: string) => {
    try {
      await revokeSharedItem(collaborationId, itemId);
      setSharedItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to revoke item."));
    }
  };

  if (loading) {
    return (
      <div className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[color-mix(in_srgb,var(--muted)_20%,transparent)] p-4 text-[12.5px] text-[var(--muted-foreground)]">
        {t("Loading collaborator dashboard…")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-[12.5px] text-red-600 dark:text-red-400">
        {error}
      </div>
    );
  }

  if (!dashboard) return null;

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-[color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color-mix(in_srgb,var(--muted)_15%,transparent)] p-4">
      <div className="flex items-center justify-between">
        <div className="text-[12.5px] font-semibold text-[var(--foreground)]">
          {t("{{username}}'s learning progression", {
            username: dashboard.username,
          })}
        </div>
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" />
          {t("Refresh")}
        </Button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <GraduationCap className="h-3.5 w-3.5" />
            {t("Mastery")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.overall_mastery_pct}%
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <BookOpen className="h-3.5 w-3.5" />
            {t("Topics studied")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.topics_studied}
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <Layers className="h-3.5 w-3.5" />
            {t("Active / Completed")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.active_paths} / {dashboard.completed_paths}
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <Clock className="h-3.5 w-3.5" />
            {t("Time spent")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.total_time_minutes}m
          </div>
        </div>
      </div>

      {/* Module / path breakdown */}
      {dashboard.module_breakdown.length > 0 ? (
        <div>
          <div className="mb-2 text-[11.5px] font-medium text-[var(--muted-foreground)]">
            {t("Mastery paths")}
          </div>
          <div className="space-y-1.5">
            {dashboard.module_breakdown.map((mod, idx) => (
              <div
                key={`${mod.path_name}-${idx}`}
                className="flex items-center justify-between rounded-lg border border-[color-mix(in_srgb,var(--border)_50%,transparent)] bg-[var(--card)] px-3 py-2 text-[12px]"
              >
                <span className="font-medium text-[var(--foreground)]">
                  {mod.path_name || t("Untitled path")}
                </span>
                <div className="flex items-center gap-3 text-[var(--muted-foreground)]">
                  <span>
                    {mod.modules} {t("modules")}
                  </span>
                  <span className="font-semibold text-[var(--foreground)]">
                    {mod.mastery_pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Shared items */}
      <div>
        <div className="mb-2 text-[11.5px] font-medium text-[var(--muted-foreground)]">
          {t("Shared research & resources ({{count}})", {
            count: sharedItems.length,
          })}
        </div>
        {sharedItems.length === 0 ? (
          <p className="text-[12px] text-[var(--muted-foreground)]">
            {t("No items shared in this collaboration yet.")}
          </p>
        ) : (
          <div className="space-y-1.5">
            {sharedItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-[color-mix(in_srgb,var(--border)_50%,transparent)] bg-[var(--card)] px-3 py-2 text-[12px]"
              >
                <div className="flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                  <span className="font-medium text-[var(--foreground)]">
                    {item.item_name}
                  </span>
                  <span className="rounded bg-[var(--muted)] px-1.5 py-0.5 text-[10.5px] text-[var(--muted-foreground)]">
                    {item.item_type.replace("_", " ")}
                  </span>
                </div>
                {item.shared_by_user_id === currentUserId ? (
                  <button
                    type="button"
                    onClick={() => void handleRevoke(item.id)}
                    className="rounded p-1 text-[var(--muted-foreground)] hover:bg-red-500/10 hover:text-red-600"
                    title={t("Revoke share")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
