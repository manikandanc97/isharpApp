"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, LoaderCircle, Pencil, Save } from "lucide-react";
import { api } from "@/components/admin/admin-api";
import { AdminWorkspaceContentSkeleton } from "@/components/skeletons/admin-layout-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SettingsSectionProps {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

type ResultReleasePolicy = "IMMEDIATE" | "SCHEDULED" | "MANUAL";

interface SettingsFormState {
  institutionName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  currentAcademicYear: string;
  defaultTestDurationMinutes: number;
  defaultPositiveMarks: number;
  defaultNegativeMarks: number;
  passingScorePercentage: number;
  autoSubmitOnTimeout: boolean;
  resultReleasePolicy: ResultReleasePolicy;
  bilingualDefault: boolean;
  allowStudentReviewAfterRelease: boolean;
}

type EditableFieldKey = keyof SettingsFormState;
type FieldErrors = Partial<Record<EditableFieldKey, string>>;

const DEFAULT_SETTINGS: SettingsFormState = {
  institutionName: "I-SHARP Academy",
  tagline: "Premier NEET & Medical Entrance Coaching Centre",
  supportEmail: "support@isharpacademy.in",
  supportPhone: "+91 94440 12345",
  currentAcademicYear: "2026-2027",
  defaultTestDurationMinutes: 180,
  defaultPositiveMarks: 4,
  defaultNegativeMarks: 1,
  passingScorePercentage: 50,
  autoSubmitOnTimeout: true,
  resultReleasePolicy: "SCHEDULED",
  bilingualDefault: true,
  allowStudentReviewAfterRelease: true,
};

const EDITABLE_KEYS = Object.keys(DEFAULT_SETTINGS) as EditableFieldKey[];

const RELEASE_POLICIES: readonly {
  key: ResultReleasePolicy;
  label: string;
  desc: string;
}[] = [
  {
    key: "SCHEDULED",
    label: "Scheduled Release",
    desc: "Results publish automatically when the exam window ends.",
  },
  {
    key: "IMMEDIATE",
    label: "Immediate Release",
    desc: "Students see their scorecard right after submission.",
  },
  {
    key: "MANUAL",
    label: "Manual Release",
    desc: "Scores are held until an administrator publishes them.",
  },
];

function validateField(key: EditableFieldKey, form: SettingsFormState): string | undefined {
  switch (key) {
    case "institutionName": {
      const v = form.institutionName.trim();
      if (!v) return "Enter the institution name.";
      if (v.length > 200) return "Must be 200 characters or fewer.";
      return undefined;
    }
    case "tagline": {
      const v = form.tagline.trim();
      if (!v) return "Enter an institution tagline.";
      if (v.length > 300) return "Must be 300 characters or fewer.";
      return undefined;
    }
    case "currentAcademicYear": {
      const v = form.currentAcademicYear.trim();
      if (!v) return "Enter the academic year.";
      if (v.length > 32) return "Must be 32 characters or fewer.";
      return undefined;
    }
    case "supportEmail": {
      const v = form.supportEmail.trim();
      if (!v) return "Enter a support email.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Enter a valid email address.";
      if (v.length > 320) return "Must be 320 characters or fewer.";
      return undefined;
    }
    case "supportPhone": {
      const v = form.supportPhone.trim();
      if (!v) return "Enter a support phone number.";
      if (v.length > 32) return "Must be 32 characters or fewer.";
      return undefined;
    }
    case "defaultTestDurationMinutes": {
      const n = form.defaultTestDurationMinutes;
      if (!Number.isInteger(n) || n < 5 || n > 360) return "Enter 5–360 minutes.";
      return undefined;
    }
    case "defaultPositiveMarks": {
      const n = form.defaultPositiveMarks;
      if (!Number.isInteger(n) || n < 1 || n > 20) return "Enter 1–20 marks.";
      return undefined;
    }
    case "defaultNegativeMarks": {
      const n = form.defaultNegativeMarks;
      if (!Number.isInteger(n) || n < 0 || n > 20) return "Enter 0–20 marks.";
      return undefined;
    }
    case "passingScorePercentage": {
      const n = form.passingScorePercentage;
      if (!Number.isInteger(n) || n < 1 || n > 100) return "Enter 1–100%.";
      return undefined;
    }
    default:
      return undefined;
  }
}

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (next: boolean) => void;
}

function ToggleRow({
  id,
  title,
  description,
  checked,
  disabled = false,
  onCheckedChange,
}: ToggleRowProps) {
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;

  return (
    <div className="flex items-center justify-between gap-6 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p id={titleId} className="text-xs font-semibold text-slate-900">
          {title}
        </p>
        <p id={descId} className="mt-0.5 text-3xs leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={titleId}
        aria-describedby={descId}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-not-allowed disabled:opacity-60 ${
          disabled ? "" : "cursor-pointer"
        } ${checked ? "bg-brand-blue" : "bg-slate-200"}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsSection({ onNotice, onError }: SettingsSectionProps) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const [form, setForm] = useState<SettingsFormState>(DEFAULT_SETTINGS);
  const [savedForm, setSavedForm] = useState<SettingsFormState>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const isDirty = EDITABLE_KEYS.some((key) => !Object.is(form[key], savedForm[key]));

  useEffect(() => {
    const controller = new AbortController();
    api<Partial<SettingsFormState>>("settings", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const nextForm: SettingsFormState = { ...DEFAULT_SETTINGS, ...data };
        setForm(nextForm);
        setSavedForm(nextForm);
      })
      .catch(() => {
        if (!controller.signal.aborted) onError("Failed to load system settings");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [onError]);

  const updateField = <K extends EditableFieldKey>(key: K, value: SettingsFormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (errors[key]) {
        const nextError = validateField(key, next);
        setErrors((prevErrs) => {
          const copy = { ...prevErrs };
          if (nextError) copy[key] = nextError;
          else delete copy[key];
          return copy;
        });
      }
      return next;
    });
  };

  const handleBlur = (key: EditableFieldKey) => {
    const msg = validateField(key, form);
    setErrors((prev) => {
      const copy = { ...prev };
      if (msg) copy[key] = msg;
      else delete copy[key];
      return copy;
    });
  };

  const handleStartEdit = () => {
    setIsEditing(true);
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLInputElement>('[name="institutionName"]')?.focus();
    });
  };

  const handleCancelEdit = () => {
    setForm(savedForm);
    setErrors({});
    setIsEditing(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing || !isDirty || saving) return;

    const nextErrors: FieldErrors = {};
    let firstInvalidKey: EditableFieldKey | null = null;
    for (const key of EDITABLE_KEYS) {
      const msg = validateField(key, form);
      if (msg) {
        nextErrors[key] = msg;
        if (!firstInvalidKey) firstInvalidKey = key;
      }
    }

    if (firstInvalidKey) {
      setErrors(nextErrors);
      const targetEl = formRef.current?.querySelector<HTMLElement>(
        `[name="${firstInvalidKey}"]`
      );
      targetEl?.focus();
      targetEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSaving(true);
    try {
      const payload: SettingsFormState = {
        institutionName: form.institutionName.trim(),
        tagline: form.tagline.trim(),
        supportEmail: form.supportEmail.trim(),
        supportPhone: form.supportPhone.trim(),
        currentAcademicYear: form.currentAcademicYear.trim(),
        defaultTestDurationMinutes: form.defaultTestDurationMinutes,
        defaultPositiveMarks: form.defaultPositiveMarks,
        defaultNegativeMarks: form.defaultNegativeMarks,
        passingScorePercentage: form.passingScorePercentage,
        autoSubmitOnTimeout: form.autoSubmitOnTimeout,
        resultReleasePolicy: form.resultReleasePolicy,
        bilingualDefault: form.bilingualDefault,
        allowStudentReviewAfterRelease: form.allowStudentReviewAfterRelease,
      };
      const updated = await api<Partial<SettingsFormState> | undefined>("settings", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      const nextSaved: SettingsFormState = updated
        ? { ...DEFAULT_SETTINGS, ...updated }
        : payload;
      setForm(nextSaved);
      setSavedForm(nextSaved);
      setErrors({});
      setIsEditing(false);
      onNotice("System configuration updated successfully");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error saving configuration");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <AdminWorkspaceContentSkeleton section="settings" />;

  const fieldId = (name: string) => `${uid}-${name}`;
  const errorId = (name: string) => `${uid}-${name}-error`;

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-3xs font-semibold uppercase tracking-wider text-brand-blue">
            Platform Configuration
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Settings
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Academy branding, academic year &amp; default examination policies.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!isEditing ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleStartEdit}
              className="h-9 gap-2 rounded-full border-slate-200 px-5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>Edit Settings</span>
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={handleCancelEdit}
                className="h-9 rounded-full border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!isDirty || saving}
                className="h-9 gap-2 rounded-full bg-brand-red px-5 text-xs font-semibold text-white shadow-primary hover:bg-brand-red-hover active:scale-95 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
              >
                {saving ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                <span>{saving ? "Saving..." : "Save Changes"}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Academy Branding & Contact */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-5">
          <h3 className="text-sm font-bold text-slate-900">Academy Branding &amp; Contact</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Organization identity and student support contact details.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={fieldId("institutionName")} className="text-xs font-semibold text-slate-700">
              Institution Name
            </Label>
            <Input
              id={fieldId("institutionName")}
              name="institutionName"
              required
              maxLength={200}
              autoComplete="organization"
              value={form.institutionName}
              aria-invalid={Boolean(errors.institutionName)}
              aria-describedby={errors.institutionName ? errorId("institutionName") : undefined}
              onChange={(e) => updateField("institutionName", e.target.value)}
              onBlur={() => handleBlur("institutionName")}
              disabled={!isEditing}
              className="h-10 text-xs disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
            />
            {errors.institutionName && (
              <p id={errorId("institutionName")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.institutionName}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("currentAcademicYear")} className="text-xs font-semibold text-slate-700">
              Current Academic Year
            </Label>
            <Input
              id={fieldId("currentAcademicYear")}
              name="currentAcademicYear"
              required
              maxLength={32}
              value={form.currentAcademicYear}
              aria-invalid={Boolean(errors.currentAcademicYear)}
              aria-describedby={errors.currentAcademicYear ? errorId("currentAcademicYear") : undefined}
              onChange={(e) => updateField("currentAcademicYear", e.target.value)}
              onBlur={() => handleBlur("currentAcademicYear")}
              disabled={!isEditing}
              className="h-10 text-xs font-semibold tabular-nums disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
            />
            {errors.currentAcademicYear && (
              <p id={errorId("currentAcademicYear")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.currentAcademicYear}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor={fieldId("tagline")} className="text-xs font-semibold text-slate-700">
              Tagline
            </Label>
            <Input
              id={fieldId("tagline")}
              name="tagline"
              required
              maxLength={300}
              value={form.tagline}
              aria-invalid={Boolean(errors.tagline)}
              aria-describedby={errors.tagline ? errorId("tagline") : undefined}
              onChange={(e) => updateField("tagline", e.target.value)}
              onBlur={() => handleBlur("tagline")}
              disabled={!isEditing}
              className="h-10 text-xs disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
            />
            {errors.tagline && (
              <p id={errorId("tagline")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.tagline}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("supportEmail")} className="text-xs font-semibold text-slate-700">
              Support Email
            </Label>
            <Input
              id={fieldId("supportEmail")}
              name="supportEmail"
              type="email"
              required
              maxLength={320}
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={form.supportEmail}
              aria-invalid={Boolean(errors.supportEmail)}
              aria-describedby={errors.supportEmail ? errorId("supportEmail") : undefined}
              onChange={(e) => updateField("supportEmail", e.target.value)}
              onBlur={() => handleBlur("supportEmail")}
              disabled={!isEditing}
              className="h-10 text-xs disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
            />
            {errors.supportEmail && (
              <p id={errorId("supportEmail")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.supportEmail}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("supportPhone")} className="text-xs font-semibold text-slate-700">
              Support Phone
            </Label>
            <Input
              id={fieldId("supportPhone")}
              name="supportPhone"
              type="tel"
              required
              maxLength={32}
              autoComplete="tel"
              value={form.supportPhone}
              aria-invalid={Boolean(errors.supportPhone)}
              aria-describedby={errors.supportPhone ? errorId("supportPhone") : undefined}
              onChange={(e) => updateField("supportPhone", e.target.value)}
              onBlur={() => handleBlur("supportPhone")}
              disabled={!isEditing}
              className="h-10 text-xs tabular-nums disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
            />
            {errors.supportPhone && (
              <p id={errorId("supportPhone")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.supportPhone}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Examination Defaults */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-5">
          <h3 className="text-sm font-bold text-slate-900">Examination &amp; Marking Defaults</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Default parameters applied when creating new tests and test series.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor={fieldId("defaultTestDurationMinutes")} className="text-xs font-semibold text-slate-700">
              Test Duration
            </Label>
            <div className="relative">
              <Input
                id={fieldId("defaultTestDurationMinutes")}
                name="defaultTestDurationMinutes"
                type="number"
                inputMode="numeric"
                min={5}
                max={360}
                step={1}
                required
                value={form.defaultTestDurationMinutes}
                aria-invalid={Boolean(errors.defaultTestDurationMinutes)}
                aria-describedby={
                  errors.defaultTestDurationMinutes
                    ? errorId("defaultTestDurationMinutes")
                    : undefined
                }
                onChange={(e) => updateField("defaultTestDurationMinutes", Number(e.target.value))}
                onBlur={() => handleBlur("defaultTestDurationMinutes")}
                disabled={!isEditing}
                className="h-10 pr-12 text-xs font-bold tabular-nums disabled:bg-slate-50/70 disabled:text-slate-700 disabled:opacity-100"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-3xs font-medium text-slate-400">
                mins
              </span>
            </div>
            {errors.defaultTestDurationMinutes && (
              <p id={errorId("defaultTestDurationMinutes")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.defaultTestDurationMinutes}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("defaultPositiveMarks")} className="text-xs font-semibold text-slate-700">
              Correct Answer (+ve)
            </Label>
            <Input
              id={fieldId("defaultPositiveMarks")}
              name="defaultPositiveMarks"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              step={1}
              required
              value={form.defaultPositiveMarks}
              aria-invalid={Boolean(errors.defaultPositiveMarks)}
              aria-describedby={
                errors.defaultPositiveMarks ? errorId("defaultPositiveMarks") : undefined
              }
              onChange={(e) => updateField("defaultPositiveMarks", Number(e.target.value))}
              onBlur={() => handleBlur("defaultPositiveMarks")}
              disabled={!isEditing}
              className="h-10 text-xs font-bold text-emerald-700 tabular-nums disabled:bg-slate-50/70 disabled:opacity-100"
            />
            {errors.defaultPositiveMarks && (
              <p id={errorId("defaultPositiveMarks")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.defaultPositiveMarks}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("defaultNegativeMarks")} className="text-xs font-semibold text-slate-700">
              Negative Penalty (-ve)
            </Label>
            <Input
              id={fieldId("defaultNegativeMarks")}
              name="defaultNegativeMarks"
              type="number"
              inputMode="numeric"
              min={0}
              max={20}
              step={1}
              required
              value={form.defaultNegativeMarks}
              aria-invalid={Boolean(errors.defaultNegativeMarks)}
              aria-describedby={
                errors.defaultNegativeMarks ? errorId("defaultNegativeMarks") : undefined
              }
              onChange={(e) => updateField("defaultNegativeMarks", Number(e.target.value))}
              onBlur={() => handleBlur("defaultNegativeMarks")}
              disabled={!isEditing}
              className="h-10 text-xs font-bold text-rose-700 tabular-nums disabled:bg-slate-50/70 disabled:opacity-100"
            />
            {errors.defaultNegativeMarks && (
              <p id={errorId("defaultNegativeMarks")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.defaultNegativeMarks}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={fieldId("passingScorePercentage")} className="text-xs font-semibold text-slate-700">
              Passing Cutoff
            </Label>
            <div className="relative">
              <Input
                id={fieldId("passingScorePercentage")}
                name="passingScorePercentage"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                step={1}
                required
                value={form.passingScorePercentage}
                aria-invalid={Boolean(errors.passingScorePercentage)}
                aria-describedby={
                  errors.passingScorePercentage ? errorId("passingScorePercentage") : undefined
                }
                onChange={(e) => updateField("passingScorePercentage", Number(e.target.value))}
                onBlur={() => handleBlur("passingScorePercentage")}
                disabled={!isEditing}
                className="h-10 pr-8 text-xs font-bold text-indigo-700 tabular-nums disabled:bg-slate-50/70 disabled:opacity-100"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-3xs font-medium text-slate-400">
                %
              </span>
            </div>
            {errors.passingScorePercentage && (
              <p id={errorId("passingScorePercentage")} className="flex items-center gap-1 text-3xs font-medium text-rose-600">
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                {errors.passingScorePercentage}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Result Release Policy */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">Scorecard &amp; Result Release</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Choose when students can view their scores and rank lists.
          </p>
        </div>

        <fieldset>
          <legend className="sr-only">Scorecard and Result Release Policy</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {RELEASE_POLICIES.map((item) => {
              const selected = form.resultReleasePolicy === item.key;
              return (
                <label
                  key={item.key}
                  className={`flex items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brand-blue/20 ${
                    isEditing ? "cursor-pointer" : "cursor-default"
                  } ${
                    selected
                      ? "border-brand-blue bg-blue-50/40"
                      : "border-slate-200"
                  } ${isEditing && !selected ? "hover:border-slate-300" : ""}`}
                >
                  <input
                    type="radio"
                    name="resultReleasePolicy"
                    value={item.key}
                    checked={selected}
                    disabled={!isEditing}
                    onChange={() => updateField("resultReleasePolicy", item.key)}
                    className="mt-0.5 size-4 accent-brand-blue focus-visible:outline-none disabled:cursor-not-allowed"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900">{item.label}</p>
                    <p className="mt-1 text-3xs leading-relaxed text-slate-500">{item.desc}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      {/* Exam Behavior */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">Examination Behavior</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Default runtime rules for active tests and post-exam review.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          <ToggleRow
            id={fieldId("autoSubmitOnTimeout")}
            title="Auto-Submit on Timer Expiry"
            description="Automatically submit active examinations when the countdown timer ends."
            checked={form.autoSubmitOnTimeout}
            disabled={!isEditing}
            onCheckedChange={(c) => updateField("autoSubmitOnTimeout", c)}
          />
          <ToggleRow
            id={fieldId("bilingualDefault")}
            title="Default Bilingual Mode (தமிழ் + English)"
            description="Display Tamil and English questions side-by-side by default for new tests."
            checked={form.bilingualDefault}
            disabled={!isEditing}
            onCheckedChange={(c) => updateField("bilingualDefault", c)}
          />
          <ToggleRow
            id={fieldId("allowStudentReviewAfterRelease")}
            title="Post-Release Solution Review"
            description="Allow students to review question-by-question answers and explanations after release."
            checked={form.allowStudentReviewAfterRelease}
            disabled={!isEditing}
            onCheckedChange={(c) => updateField("allowStudentReviewAfterRelease", c)}
          />
        </div>
      </section>
    </form>
  );
}
