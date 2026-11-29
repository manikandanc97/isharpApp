import type {
  DemoSelectionRules,
  DemoTestConfiguration,
} from "@/components/demo-test/demo-test.types";
import type { CountOptionItem } from "./demo-settings-options-editor";

export const DEFAULT_SELECTION_RULES: DemoSelectionRules = {
  autoRandomSelection: true,
  visitorRepeatPrevention: true,
  equivalentRepeatPrevention: true,
  globalExposureBalancing: true,
  recentPaperUniqueness: true,
  recentPaperWindow: 25,
  maxPaperOverlapRatio: 0.5,
  shuffleQuestions: true,
  shuffleOptions: true,
  cooldownHours: 24,
  strictNoRepeat: false,
  smartReuseAfterExhaustion: true,
  minUniquePoolSize: 12,
  chapterDiversity: true,
  questionTypeDiversity: true,
  minImageQuestions: 0,
  difficultyDistribution: { EASY: 40, MEDIUM: 40, HARD: 20 },
  weightingMode: "WEIGHTED",
};

export const PRESET_SUGGESTIONS: CountOptionItem[] = [
  { count: 9, durationMinutes: 20, label: "Quick Sprint" },
  { count: 15, durationMinutes: 20, label: "Standard Demo" },
  { count: 30, durationMinutes: 40, label: "Mini Mock" },
  { count: 45, durationMinutes: 60, label: "Subject Mock" },
  { count: 90, durationMinutes: 90, label: "Half NEET" },
];

export function normalizeCountOptions(
  config: DemoTestConfiguration,
): CountOptionItem[] {
  if (config.countOptions?.length) {
    return config.countOptions.map((o) => ({
      count: o.count,
      durationMinutes: o.durationMinutes,
      label: o.label || `${o.count} Questions`,
    }));
  }
  const fallbackCount = config.defaultQuestionCount || 15;
  return [
    {
      count: fallbackCount,
      durationMinutes: config.defaultDurationMinutes || 20,
      label: `${fallbackCount} Questions`,
    },
  ];
}

export function validateDemoCountOptions(
  options: CountOptionItem[],
): string | null {
  const seenCounts = new Set<number>();
  for (const opt of options) {
    if (opt.count < 1 || opt.count > 180) {
      return "Question count in each option must be between 1 and 180.";
    }
    if (opt.durationMinutes < 1 || opt.durationMinutes > 240) {
      return "Duration in each option must be between 1 and 240 minutes.";
    }
    if (seenCounts.has(opt.count)) {
      return `Duplicate question count (${opt.count} Qs). Each option must have a unique question count.`;
    }
    seenCounts.add(opt.count);
  }
  return null;
}
