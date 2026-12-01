"use client";

import { useEffect, useId, useState } from "react";
import {
  BookOpen,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Layers,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import {
  getCollaboratorDashboard,
  listSharedItems,
  previewSharedItem,
  revokeSharedItem,
  type LearningDashboard,
  type SharedItem,
  type SharedItemPreview,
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
  const previewTitleId = useId();
  const [dashboard, setDashboard] = useState<LearningDashboard | null>(null);
  const [sharedItems, setSharedItems] = useState<SharedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<SharedItemPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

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

  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  const handlePreview = async (item: SharedItem) => {
    setPreviewLoading(true);
    setError("");
    try {
      const data = await previewSharedItem(collaborationId, item.id);
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to load preview."));
    } finally {
      setPreviewLoading(false);
    }
  };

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
      <div
        role="alert"
        className="mt-3 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-[12.5px] text-red-600 dark:text-red-400"
      >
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
          <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {t("Refresh")}
        </Button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Mastery")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.overall_mastery_pct}%
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Topics studied")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.topics_studied}
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Active / Completed")}
          </div>
          <div className="mt-1 text-lg font-semibold text-[var(--foreground)]">
            {dashboard.active_paths} / {dashboard.completed_paths}
          </div>
        </div>
        <div className="rounded-lg border border-[color-mix(in_srgb,var(--border)_60%,transparent)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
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
                <div className="flex min-w-0 items-center gap-2">
                  <FileText
                    className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    disabled={previewLoading}
                    onClick={() => void handlePreview(item)}
                    className="inline-flex items-center gap-1 truncate font-medium text-[var(--foreground)] hover:underline"
                  >
                    <span className="truncate">{item.item_name}</span>
                    <Eye className="h-3 w-3 shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                  </button>
                  <span className="shrink-0 rounded bg-[var(--muted)] px-1.5 py-0.5 text-[10.5px] text-[var(--muted-foreground)]">
                    {item.item_type.replace("_", " ")}
                  </span>
                </div>
                {item.shared_by_user_id === currentUserId ? (
                  <button
                    type="button"
                    onClick={() => void handleRevoke(item.id)}
                    aria-label={t("Revoke share for {{name}}", {
                      name: item.item_name,
                    })}
                    className="rounded p-1 text-[var(--muted-foreground)] hover:bg-red-500/10 hover:text-red-600"
                    title={t("Revoke share")}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Read-only shared item preview dialog */}
      {preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreview(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={previewTitleId}
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  id={previewTitleId}
                  className="text-[15px] font-semibold text-[var(--foreground)]"
                >
                  {preview.item_name}
                </h3>
                <p className="text-[11.5px] text-[var(--muted-foreground)]">
                  {t("Shared by {{username}}", { username: preview.shared_by })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label={t("Close")}
                className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13px] text-[var(--foreground)]">
              {preview.item_type === "research_report" ? (
                preview.content ? (
                  <pre className="whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 font-sans text-[12.5px] leading-relaxed">
                    {preview.content}
                  </pre>
                ) : (
                  <p className="text-[var(--muted-foreground)]">
                    {t("No report body was attached to this share.")}
                  </p>
                )
              ) : null}

              {preview.item_type === "mastery_path" ? (
                <div className="space-y-2">
                  <div className="text-[12px] text-[var(--muted-foreground)]">
                    {t("Mastery: {{pct}}% · Stage: {{stage}}", {
                      pct: preview.mastery_pct ?? 0,
                      stage: preview.stage || "active",
                    })}
                  </div>
                  {(preview.modules ?? []).length === 0 ? (
                    <p className="text-[var(--muted-foreground)]">
                      {t("No modules found for this path.")}
                    </p>
                  ) : (
                    (preview.modules ?? []).map((mod, idx) => (
                      <div
                        key={`${mod.name}-${idx}`}
                        className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3"
                      >
                        <div className="font-medium">{mod.name}</div>
                        {mod.objective ? (
                          <p className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                            {mod.objective}
                          </p>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              {preview.item_type === "knowledge_base" ? (
                (preview.files ?? []).length === 0 ? (
                  <p className="text-[var(--muted-foreground)]">
                    {t("No files found in this knowledge base.")}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {(preview.files ?? []).map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[12px]"
                      >
                        <span className="truncate font-medium">{f.name}</span>
                        <span className="shrink-0 text-[var(--muted-foreground)]">
                          {Math.max(1, Math.round(f.size / 1024))} KB
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
