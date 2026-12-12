"use client";

import type { ReactNode } from "react";

export interface EmptyStateProps {
  text: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  text,
  description,
  icon,
  action,
  className = "py-10 text-center text-xs font-medium text-slate-600",
}: EmptyStateProps) {
  return (
    <div className={className}>
      {icon && <div className="mb-2 flex justify-center">{icon}</div>}
      <p>{text}</p>
      {description && (
        <p className="mt-1 text-xs font-normal text-slate-500">{description}</p>
      )}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}
