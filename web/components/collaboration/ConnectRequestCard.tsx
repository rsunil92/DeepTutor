"use client";

import { Check, UserPlus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import type { CollaborationRequest } from "@/lib/collaboration-api";

interface ConnectRequestCardProps {
  request: CollaborationRequest;
  direction: "received" | "sent";
  busy?: boolean;
  onAccept?: (id: string) => void;
  onDecline?: (id: string) => void;
}

export function ConnectRequestCard({
  request,
  direction,
  busy = false,
  onAccept,
  onDecline,
}: ConnectRequestCardProps) {
  const { t } = useTranslation();
  const displayName =
    direction === "received" ? request.from_username : request.to_username;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <UserPlus className="h-4 w-4" />
        </div>
        <div>
          <div className="text-[13.5px] font-medium text-[var(--foreground)]">
            {direction === "received"
              ? t("{{username}} wants to collaborate", { username: displayName })
              : t("Request sent to {{username}}", { username: displayName })}
          </div>
          {request.message ? (
            <p className="mt-0.5 text-[12px] text-[var(--muted-foreground)]">
              &ldquo;{request.message}&rdquo;
            </p>
          ) : null}
        </div>
      </div>

      {direction === "received" ? (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => onAccept?.(request.id)}
          >
            <Check className="mr-1 h-3.5 w-3.5" />
            {t("Accept")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => onDecline?.(request.id)}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            {t("Decline")}
          </Button>
        </div>
      ) : (
        <span className="rounded-full bg-[var(--muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)]">
          {t("Pending")}
        </span>
      )}
    </div>
  );
}
