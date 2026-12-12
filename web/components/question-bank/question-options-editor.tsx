/* eslint-disable @next/next/no-img-element */
"use client";

import { Check, ImagePlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { Draft } from "./types";

export function QuestionOptionsEditor({
  options,
  chooseCorrect,
  patchOption,
  uploadImage,
}: {
  options: Draft["options"];
  chooseCorrect: (index: number) => void;
  patchOption: (index: number, patch: Partial<Draft["options"][number]>) => void;
  uploadImage: (file: File, apply: (url: string) => void) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <div className="type-label uppercase text-slate-500">
        Answer options
      </div>
      {options.map((option, index) => {
        const legacy = ["A", "B", "C", "D"];
        const legacyIdx = legacy.indexOf(option.label?.toUpperCase());
        const displayLabel =
          legacyIdx !== -1
            ? String(legacyIdx + 1)
            : option.label || String(index + 1);
        return (
          <div
            key={option.label || index}
            className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 md:flex-row md:items-center"
          >
            <button
              type="button"
              onClick={() => chooseCorrect(index)}
              aria-label={`Mark option ${displayLabel} as correct`}
              aria-pressed={option.isCorrect}
              className={`grid size-10 shrink-0 place-items-center rounded-full border-2 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-1 ${
                option.isCorrect
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-300 text-slate-600 hover:border-slate-400"
              }`}
            >
              {option.isCorrect ? <Check className="size-4" aria-hidden="true" /> : displayLabel}
            </button>
            <Input
              className="h-9 flex-1 bg-white text-xs sm:text-sm"
              aria-label={`Option ${displayLabel} Tamil text`}
              placeholder={`Option (${displayLabel}) தமிழ்`}
              value={option.textTa}
              onChange={(e) => patchOption(index, { textTa: e.target.value })}
            />
            <Input
              className="h-9 flex-1 bg-white text-xs sm:text-sm"
              aria-label={`Option ${displayLabel} English text`}
              placeholder={`Option (${displayLabel}) English`}
              value={option.textEn}
              onChange={(e) => patchOption(index, { textEn: e.target.value })}
            />
            <label
              className="grid shrink-0 cursor-pointer place-items-center rounded-lg border border-dashed border-slate-300 px-3 py-2 text-slate-600 transition hover:border-slate-400 focus-within:ring-2 focus-within:ring-brand-blue"
              title={`Upload image for option ${displayLabel}`}
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              <span className="sr-only">Upload image for option {displayLabel}</span>
              <input
                className="sr-only"
                type="file"
                aria-label={`Upload image for option ${displayLabel}`}
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) =>
                  e.target.files?.[0] &&
                  void uploadImage(e.target.files[0], (url) =>
                    patchOption(index, { imageUrl: url }),
                  )
                }
              />
            </label>
            {option.imageUrl && (
              <img
                src={option.imageUrl}
                alt={`Option (${displayLabel})`}
                className="max-h-24 rounded-lg object-contain"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

