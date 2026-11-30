"use client";

import { useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Share2, Trash2, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import type { Collaboration } from "@/lib/collaboration-api";
import { CollaboratorDashboard } from "./CollaboratorDashboard";
import { ShareItemDialog } from "./ShareItemDialog";

interface CollaboratorCardProps {
  collaboration: Collaboration;
  currentUserId: string;
  onRemove: (collabId: string) => void;
}

export function CollaboratorCard({
  collaboration,
  currentUserId,
  onRemove,
}: CollaboratorCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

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
            <Users className="h-4 w-4" />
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
            onClick={() => setExpanded((prev) => !prev)}
          >
            <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
            {expanded ? t("Hide dashboard") : t("View dashboard")}
            {expanded ? (
              <ChevronUp className="ml-1 h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="ml-1 h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="mr-1.5 h-3.5 w-3.5" />
            {t("Share item")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onRemove(collaboration.id)}
            title={t("Remove collaborator")}
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--muted-foreground)] hover:text-red-600" />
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
    </div>
  );
}
