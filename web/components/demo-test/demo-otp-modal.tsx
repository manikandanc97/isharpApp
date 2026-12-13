"use client";

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { DemoOtpGate, type DemoOtpPublicStatus } from "./demo-otp-gate";

interface DemoOtpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  otpStatus: DemoOtpPublicStatus | null;
  onVerified: () => void;
  onCancel: () => void;
}

export function DemoOtpModal({
  open,
  onOpenChange,
  otpStatus,
  onVerified,
  onCancel,
}: DemoOtpModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-3xl p-6">
        <DialogTitle className="sr-only">
          Demo Test Mobile Verification
        </DialogTitle>
        <DemoOtpGate
          otpStatus={otpStatus}
          onVerified={onVerified}
          onCancel={onCancel}
        />
      </DialogContent>
    </Dialog>
  );
}
