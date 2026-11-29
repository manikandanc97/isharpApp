"use client";

import type { ReactNode } from "react";

interface BilingualQuestionTextProps {
  textEn?: string | null;
  textTa?: string | null;
  mode?: "BILINGUAL" | "EN" | "TA";
  order?: "en-first" | "ta-first";
  enClassName?: string;
  taClassName?: string;
  className?: string;
  fallback?: ReactNode;
}

export function BilingualQuestionText({
  textEn,
  textTa,
  mode = "BILINGUAL",
  order = "en-first",
  enClassName = "text-sm font-medium leading-relaxed text-slate-900 whitespace-pre-wrap",
  taClassName = "font-tamil text-xs leading-relaxed text-slate-700 whitespace-pre-wrap",
  className = "space-y-1.5",
  fallback = null,
}: BilingualQuestionTextProps) {
  const showEn = Boolean(textEn) && (mode === "BILINGUAL" || mode === "EN" || !textTa);
  const showTa = Boolean(textTa) && (mode === "BILINGUAL" || mode === "TA" || !textEn);

  if (!showEn && !showTa) return <>{fallback}</>;

  const enNode = showEn ? <p className={enClassName}>{textEn}</p> : null;
  const taNode = showTa ? <p className={taClassName}>{textTa}</p> : null;

  return (
    <div className={className}>
      {order === "ta-first" ? (
        <>
          {taNode}
          {enNode}
        </>
      ) : (
        <>
          {enNode}
          {taNode}
        </>
      )}
    </div>
  );
}
