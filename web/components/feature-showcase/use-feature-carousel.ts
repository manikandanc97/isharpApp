"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { features, ROTATION_INTERVAL_MS } from "@/data/features";

export function useFeatureCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPointerOver, setIsPointerOver] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);

  const shouldPause = isPointerOver || hasFocus;
  const activeFeature = features[activeIndex];

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Slide rotation timer (progress bar is driven by CSS animation in FeatureShowcaseTabs)
  useEffect(() => {
    if (
      shouldPause ||
      (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setActiveIndex((current) => (current + 1) % features.length);
    }, ROTATION_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [shouldPause]);

  const goTo = (index: number) => {
    setActiveIndex((index + features.length) % features.length);
  };

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number;

    switch (event.key) {
      case "ArrowLeft":
        nextIndex = (index - 1 + features.length) % features.length;
        break;
      case "ArrowRight":
        nextIndex = (index + 1) % features.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = features.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    goTo(nextIndex);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`#feature-tab-${nextIndex}`)
      ?.focus();
  }

  return {
    activeIndex,
    activeFeature,
    shouldPause,
    goTo,
    handleTabKeyDown,
    setIsPointerOver,
    setHasFocus,
  };
}

