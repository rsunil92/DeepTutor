"use client";

import { useState } from "react";
import { Share2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import { shareItem, type ItemType } from "@/lib/collaboration-api";

interface ShareItemDialogProps {
  open: boolean;
  collaborationId: string;
  partnerUsername: string;
  onClose: () => void;
  onShared?: () => void;
}

export function ShareItemDialog({
  open,
  collaborationId,
  partnerUsername,
  onClose,
  onShared,
}: ShareItemDialogProps) {
  const { t } = useTranslation();
  const [itemType, setItemType] = useState<ItemType>("knowledge_base");
  const [itemName, setItemName] = useState("");
  const [itemId, setItemId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = itemName.trim();
    const trimmedId = (itemId.trim() || trimmedName).slice(0, 256);
    if (!trimmedName) {
      setError(t("Please enter a name for the item."));
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await shareItem(collaborationId, {
        item_type: itemType,
        item_id: trimmedId,
        item_name: trimmedName,
      });
      setItemName("");
      setItemId("");
      onShared?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to share item."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--foreground)]">
            <Share2 className="h-4 w-4" />
            {t("Share with {{username}}", { username: partnerUsername })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              {t("Resource type")}
            </label>
            <select
              value={itemType}
              onChange={(e) => setItemType(e.target.value as ItemType)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[13px] text-[var(--foreground)]"
            >
              <option value="knowledge_base">{t("Knowledge base")}</option>
              <option value="research_report">{t("Deep research report")}</option>
              <option value="mastery_path">{t("Mastery path")}</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              {t("Item name")}
            </label>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={t("e.g. Transformer Papers KB")}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[13px] text-[var(--foreground)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--muted-foreground)]">
              {t("Item ID / slug (optional)")}
            </label>
            <input
              type="text"
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              placeholder={t("Defaults to item name if left blank")}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[13px] text-[var(--foreground)]"
            />
          </div>

          {error ? (
            <p className="text-[12px] text-red-600 dark:text-red-400">{error}</p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? t("Sharing…") : t("Share")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
