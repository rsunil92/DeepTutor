"use client";

import { useEffect, useId, useState } from "react";
import { Check, Share2, Users, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import { fetchAuthStatus } from "@/lib/auth";
import {
  listCollaborations,
  shareItem,
  type Collaboration,
  type ItemType,
} from "@/lib/collaboration-api";

interface ShareWithCollaboratorButtonProps {
  itemType: ItemType;
  itemId: string;
  itemName: string;
  metadata?: Record<string, unknown>;
  size?: "sm" | "md";
  className?: string;
}

export function ShareWithCollaboratorButton({
  itemType,
  itemId,
  itemName,
  metadata,
  size = "sm",
  className = "",
}: ShareWithCollaboratorButtonProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");
  const [collaborations, setCollaborations] = useState<Collaboration[]>([]);
  const [loading, setLoading] = useState(false);
  const [sharedWith, setSharedWith] = useState<Set<string>>(new Set());
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    void Promise.all([fetchAuthStatus(), listCollaborations()])
      .then(([auth, collabs]) => {
        if (cancelled) return;
        setCurrentUserId(auth?.user_id || "");
        setCollaborations(collabs);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : t("Failed to load collaborators."),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const handleShare = async (collabId: string) => {
    setSharingId(collabId);
    setError("");
    try {
      await shareItem(collabId, {
        item_type: itemType,
        item_id: itemId,
        item_name: itemName,
        ...(metadata ? { metadata } : {}),
      });
      setSharedWith((prev) => new Set(prev).add(collabId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to share item."));
    } finally {
      setSharingId(null);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size={size}
        onClick={() => setOpen(true)}
        className={className}
        title={t("Share with collaborator")}
      >
        <Share2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        {t("Share")}
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div
                id={headingId}
                className="flex items-center gap-2 text-[15px] font-semibold text-[var(--foreground)]"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {t("Share with collaborator")}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("Close")}
                className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-1.5 text-[12px] text-[var(--muted-foreground)]">
              {t('Sharing "{{name}}"', { name: itemName })}
            </p>

            {error ? (
              <p role="alert" className="mt-3 text-[12px] text-red-600 dark:text-red-400">
                {error}
              </p>
            ) : null}

            <div className="mt-4 space-y-2">
              {loading ? (
                <p className="text-[12.5px] text-[var(--muted-foreground)]">
                  {t("Loading collaborators…")}
                </p>
              ) : collaborations.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border)] p-4 text-[12.5px] text-[var(--muted-foreground)]">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t(
                    "No collaborators yet. Connect with someone in Settings → Collaboration.",
                  )}
                </div>
              ) : (
                collaborations.map((collab) => {
                  const partnerName =
                    collab.user_a_id === currentUserId
                      ? collab.user_b_username
                      : collab.user_a_username;
                  const done = sharedWith.has(collab.id);
                  return (
                    <div
                      key={collab.id}
                      className="flex items-center justify-between rounded-xl border border-[color-mix(in_srgb,var(--border)_70%,transparent)] bg-[var(--background)] px-3.5 py-2.5"
                    >
                      <span className="text-[13px] font-medium text-[var(--foreground)]">
                        {partnerName}
                      </span>
                      <Button
                        size="sm"
                        variant={done ? "secondary" : "primary"}
                        disabled={done || sharingId === collab.id}
                        onClick={() => void handleShare(collab.id)}
                      >
                        {done ? (
                          <>
                            <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            {t("Shared")}
                          </>
                        ) : sharingId === collab.id ? (
                          t("Sharing…")
                        ) : (
                          t("Share")
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
