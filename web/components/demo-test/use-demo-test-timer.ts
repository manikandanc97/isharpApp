"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";

interface UseDemoTestTimerOptions {
  totalSeconds: number;
  startedAtMs: number;
  isSubmittedRef: MutableRefObject<boolean>;
  onAutoSubmit: () => void;
}

export function useDemoTestTimer({
  totalSeconds,
  startedAtMs,
  isSubmittedRef,
  onAutoSubmit,
}: UseDemoTestTimerOptions) {
  const [secondsRemaining, setSecondsRemaining] = useState(() => {
    const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
    return Math.max(0, totalSeconds - Math.max(0, elapsed));
  });
  const onAutoSubmitRef = useRef(onAutoSubmit);

  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
  }, [onAutoSubmit]);

  useEffect(() => {
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
      const next = Math.max(0, totalSeconds - Math.max(0, elapsed));
      setSecondsRemaining(next);
      if (next <= 0) {
        clearInterval(timer);
        if (!isSubmittedRef.current) {
          isSubmittedRef.current = true;
          onAutoSubmitRef.current();
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [totalSeconds, startedAtMs, isSubmittedRef]);

  const isLowTime = secondsRemaining <= 120; // 2 minutes

  return {
    secondsRemaining,
    isLowTime,
  };
}
