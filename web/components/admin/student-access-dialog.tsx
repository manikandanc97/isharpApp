"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { User } from "./admin-types";

export interface StudentAccessDialogProps {
  user: User | null;
  onClose: () => void;
  onConfirm: (params: {
    paymentStatus: string;
    paidAccessUntil: string;
    reason: string;
  }) => Promise<void>;
}

const PAYMENT_STATUSES = ["PENDING", "PAID", "EXPIRED", "CANCELLED"] as const;
type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

function resolveInitialStatus(user: User): PaymentStatus {
  const s = user.institutionMembership?.paymentStatus;
  if (
    s &&
    s !== "NOT_REQUIRED" &&
    PAYMENT_STATUSES.includes(s as PaymentStatus)
  ) {
    return s as PaymentStatus;
  }
  return "PENDING";
}

function StudentAccessForm({
  user,
  onClose,
  onConfirm,
}: {
  user: User;
  onClose: () => void;
  onConfirm: StudentAccessDialogProps["onConfirm"];
}) {
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(() =>
    resolveInitialStatus(user),
  );
  const [paidAccessUntil, setPaidAccessUntil] = useState(
    () => user.institutionMembership?.paidAccessUntil?.slice(0, 10) ?? "",
  );
  const [reason, setReason] = useState(
    "External student payment access updated",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleConfirm() {
    if (!reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await onConfirm({
        paymentStatus,
        paidAccessUntil,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Update failed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="space-y-4 py-2">
        <p className="text-sm text-muted-foreground">
          Updating external access for{" "}
          <span className="font-medium text-foreground">
            {user.displayName}
          </span>
          .
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="access-payment-status">Payment status</Label>
          <Select
            value={paymentStatus}
            onValueChange={(v) => setPaymentStatus(v as PaymentStatus)}
          >
            <SelectTrigger id="access-payment-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {paymentStatus === "PAID" && (
          <div className="space-y-1.5">
            <Label htmlFor="access-expiry">
              Paid access expiry{" "}
              <span className="font-normal text-muted-foreground">
                (YYYY-MM-DD, leave blank for no expiry)
              </span>
            </Label>
            <Input
              id="access-expiry"
              type="date"
              value={paidAccessUntil}
              onChange={(e) => setPaidAccessUntil(e.target.value)}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="access-reason">Reason *</Label>
          <Input
            id="access-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter reason for access change"
          />
        </div>

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          onClick={() => void handleConfirm()}
          disabled={submitting || !reason.trim()}
        >
          {submitting ? "Saving…" : "Save Access"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function StudentAccessDialog({
  user,
  onClose,
  onConfirm,
}: StudentAccessDialogProps) {
  return (
    <Dialog
      open={Boolean(user)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Student Access</DialogTitle>
        </DialogHeader>
        {user ? (
          <StudentAccessForm
            key={user.id}
            user={user}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
