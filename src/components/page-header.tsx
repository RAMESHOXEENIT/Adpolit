import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Shared modern page header: gradient eyebrow + title + description with an
 * optional icon chip and right-aligned actions (filters, buttons).
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  icon: Icon,
  actions,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  eyebrow?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col justify-between gap-5 sm:flex-row sm:items-end", className)}>
      <div className="min-w-0">
        {(eyebrow || Icon) && (
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
            {Icon && <Icon className="h-4 w-4" />}
            {eyebrow && <span>{eyebrow}</span>}
          </div>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        {description && (
          <div className="mt-2 text-sm text-muted-foreground">{description}</div>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}