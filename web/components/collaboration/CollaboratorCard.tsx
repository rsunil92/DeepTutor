"use client";

import { useEffect, useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Share2, Trash2, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { Collaboration } from "@/lib/collaboration-api";
import { CollaboratorDashboard } from "./CollaboratorDashboard";
import { ShareItemDialog } from "./ShareItemDialog";

interface CollaboratorCardProps {
  collaboration: Collaboration;
  currentUserId: string;
  defaultExpanded?: boolean;
  onRemove: (collabId: string) => void;
}

export function CollaboratorCard({
  collaboration,
  currentUserId,
  defaultExpanded = false,
  onRemove,
}: CollaboratorCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (defaultExpanded) setExpanded(true);
  }, [defaultExpanded]);

  const partnerUsername =
    collaboration.user_a_id === currentUserId
      ? collaboration.user_b_username
      : collaboration.user_a_username;
  const syncMode = collaboration.sync_preferences?.[currentUserId] ?? "async";

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[14px] font-semibold text-[var(--foreground)]">
              {partnerUsername}
            </div>
            <div className="text-[11.5px] text-[var(--muted-foreground)]">
              {t("Sync: {{mode}}", { mode: syncMode })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <BarChart3 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {expanded ? t("Hide dashboard") : t("View dashboard")}
            {expanded ? (
              <ChevronUp className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t("Share item")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmRemoveOpen(true)}
            aria-label={t("Remove {{username}} from collaborators", {
              username: partnerUsername,
            })}
            title={t("Remove collaborator")}
          >
            <Trash2
              className="h-3.5 w-3.5 text-[var(--muted-foreground)] hover:text-red-600"
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      {expanded ? (
        <CollaboratorDashboard
          collaborationId={collaboration.id}
          currentUserId={currentUserId}
          refreshTick={refreshTick}
        />
      ) : null}

      <ShareItemDialog
        open={shareOpen}
        collaborationId={collaboration.id}
        partnerUsername={partnerUsername}
        onClose={() => setShareOpen(false)}
        onShared={() => setRefreshTick((n) => n + 1)}
      />

      <ConfirmDialog
        open={confirmRemoveOpen}
        title={t("Remove {{username}}?", { username: partnerUsername })}
        tone="danger"
        confirmLabel={t("Remove")}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          onRemove(collaboration.id);
        }}
        onCancel={() => setConfirmRemoveOpen(false)}
      >
        {t(
          "This will end your collaboration with {{username}} and revoke all items shared between you.",
          { username: partnerUsername },
        )}
      </ConfirmDialog>
    </div>
  );
}
