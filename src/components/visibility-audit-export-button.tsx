"use client";

import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

interface VisibilityAuditExportButtonProps {
  audit: {
    id: string;
    url: string;
    overall_score: number;
    category_scores: Record<string, number>;
    findings: Array<{
      category: string;
      severity: string;
      title: string;
      description: string;
      fix: string;
      pageUrl?: string;
      location?: string;
      affectedItems?: string[];
      affectedItemCount?: number;
    }>;
    status: string;
    created_at: string;
  };
}

export function VisibilityAuditExportButton({ audit }: VisibilityAuditExportButtonProps) {
  function exportAudit() {
    const hostname = new URL(audit.url).hostname.replace(/[^a-z0-9]/gi, "_");
    const date = new Date(audit.created_at).toISOString().split("T")[0];
    const filename = `visibility-audit-${hostname}-${date}.json`;

    const exportData = {
      id: audit.id,
      url: audit.url,
      overall_score: audit.overall_score,
      category_scores: audit.category_scores,
      status: audit.status,
      created_at: audit.created_at,
      findings: audit.findings ?? [],
      exported_at: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void exportAudit()}
      className="border-border text-foreground hover:bg-accent"
    >
      <Download className="h-4 w-4 shrink-0" /> Export
    </Button>
  );
}