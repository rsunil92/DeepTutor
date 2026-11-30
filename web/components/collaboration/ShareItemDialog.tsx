"use client";

import { useEffect, useId, useState } from "react";
import { Share2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@/components/ui/Button";
import { inputClass, selectClass } from "@/components/settings/shared";
import { listKnowledgeBases } from "@/features/knowledge/api/client";
import { fetchMasteryTopicIndex } from "@/lib/learning-api";
import { knowledgeBaseRef } from "@/lib/knowledge-helpers";
import { shareItem, type ItemType } from "@/lib/collaboration-api";

interface ShareItemDialogProps {
  open: boolean;
  collaborationId: string;
  partnerUsername: string;
  onClose: () => void;
  onShared?: () => void;
}

interface PickableResource {
  id: string;
  name: string;
}

export function ShareItemDialog({
  open,
  collaborationId,
  partnerUsername,
  onClose,
  onShared,
}: ShareItemDialogProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const typeSelectId = useId();
  const pickSelectId = useId();
  const nameInputId = useId();
  const idInputId = useId();

  const [itemType, setItemType] = useState<ItemType>("knowledge_base");
  const [itemName, setItemName] = useState("");
  const [itemId, setItemId] = useState("");
  const [kbs, setKbs] = useState<PickableResource[]>([]);
  const [paths, setPaths] = useState<PickableResource[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      listKnowledgeBases().catch(() => []),
      fetchMasteryTopicIndex().catch(() => []),
    ]).then(([kbList, topicList]) => {
      if (cancelled) return;
      setKbs(
        (Array.isArray(kbList) ? kbList : []).map((kb) => ({
          id: knowledgeBaseRef(kb),
          name: kb.name,
        })),
      );
      setPaths(
        (Array.isArray(topicList) ? topicList : []).map((topic) => ({
          id: topic.path_id || "",
          name: topic.name || "Untitled path",
        })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const pickableList =
    itemType === "knowledge_base"
      ? kbs
      : itemType === "mastery_path"
        ? paths
        : [];

  const handlePickExisting = (selectedId: string) => {
    const found = pickableList.find((item) => item.id === selectedId);
    if (found) {
      setItemId(found.id);
      setItemName(found.name);
    } else {
      setItemId("");
      setItemName("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = itemName.trim();
    const trimmedId = (itemId.trim() || trimmedName).slice(0, 256);
    if (!trimmedName) {
      setError(t("Please select or enter an item to share."));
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            {t("Share with {{username}}", { username: partnerUsername })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor={typeSelectId}
              className="mb-1 block text-[12px] font-medium text-[var(--muted-foreground)]"
            >
              {t("Resource type")}
            </label>
            <select
              id={typeSelectId}
              value={itemType}
              onChange={(e) => {
                setItemType(e.target.value as ItemType);
                setItemId("");
                setItemName("");
              }}
              className={selectClass}
            >
              <option value="knowledge_base">{t("Knowledge base")}</option>
              <option value="research_report">{t("Deep research report")}</option>
              <option value="mastery_path">{t("Mastery path")}</option>
            </select>
          </div>

          {pickableList.length > 0 ? (
            <div>
              <label
                htmlFor={pickSelectId}
                className="mb-1 block text-[12px] font-medium text-[var(--muted-foreground)]"
              >
                {itemType === "knowledge_base"
                  ? t("Choose a knowledge base")
                  : t("Choose a mastery path")}
              </label>
              <select
                id={pickSelectId}
                value={itemId}
                onChange={(e) => handlePickExisting(e.target.value)}
                className={selectClass}
              >
                <option value="">{t("Select from your library…")}</option>
                {pickableList.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor={nameInputId}
              className="mb-1 block text-[12px] font-medium text-[var(--muted-foreground)]"
            >
              {t("Item name")}
            </label>
            <input
              id={nameInputId}
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={t("e.g. Transformer Papers KB")}
              className={inputClass}
            />
          </div>

          {pickableList.length === 0 ? (
            <div>
              <label
                htmlFor={idInputId}
                className="mb-1 block text-[12px] font-medium text-[var(--muted-foreground)]"
              >
                {t("Item ID / slug (optional)")}
              </label>
              <input
                id={idInputId}
                type="text"
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                placeholder={t("Defaults to item name if left blank")}
                className={inputClass}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-[12px] text-red-600 dark:text-red-400">
              {error}
            </p>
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
