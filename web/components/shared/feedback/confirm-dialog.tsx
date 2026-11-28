"use client";

import { AlertTriangle, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void> | void;
  isLoading?: boolean;
  variant?: "destructive" | "default";
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  isLoading = false,
  variant = "destructive",
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
}: ConfirmDialogProps) {
  const isDestructive = variant === "destructive";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isLoading) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-sm sm:max-w-md p-6 sm:p-7">
        <DialogHeader className="flex flex-col items-center sm:items-start text-center sm:text-left gap-3 pr-8">
          <div
            className={`flex size-11 shrink-0 items-center justify-center rounded-2xl border shadow-2xs ${
              isDestructive
                ? "border-rose-200 bg-rose-50 text-brand-red"
                : "border-slate-200 bg-slate-50 text-brand-blue"
            }`}
          >
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <DialogTitle className="text-lg font-bold tracking-tight text-slate-900">
              {title}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm leading-relaxed text-slate-600 font-normal">
              {description}
            </DialogDescription>
          </div>
        </DialogHeader>

        <DialogFooter className="mt-4 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 sm:gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isLoading}
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto rounded-full px-5 text-xs font-semibold"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            disabled={isLoading}
            onClick={() => void onConfirm()}
            className={`w-full sm:w-auto rounded-full px-5 text-xs font-semibold text-white ${
              isDestructive
                ? "bg-brand-red hover:bg-brand-red-hover shadow-primary"
                : "bg-brand-blue hover:bg-brand-blue-hover shadow-secondary"
            }`}
          >
            {isLoading && (
              <LoaderCircle className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
            )}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
