"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";

export function VisibilityAuditDeleteButton({
  auditId,
  website,
  redirectToList = false,
}: {
  auditId: string;
  website: string;
  redirectToList?: boolean;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deleteAudit() {
    if (deleting || !window.confirm(`Delete the visibility audit for ${website}? This cannot be undone.`)) {
      return;
    }

    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/visibility-audits/${auditId}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to delete this audit.");
      }

      if (redirectToList) router.replace("/visibility-audit");
      router.refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Unable to delete this audit.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={deleting}
        onClick={() => void deleteAudit()}
        className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
      >
        {deleting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Trash2 className="h-4 w-4" />
        )}
        {deleting ? "Removing…" : "Remove audit"}
      </Button>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
