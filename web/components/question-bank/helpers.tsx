"use client";

import { Upload } from "lucide-react";
import { api } from "@/components/admin/admin-api";

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return api<T>(path, init);
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
      {label}
      <span className="contents [&>input]:rounded-lg [&>input]:border [&>input]:border-slate-300 [&>input]:px-3 [&>input]:py-2.5 [&>select]:rounded-lg [&>select]:border [&>select]:border-slate-300 [&>select]:px-3 [&>select]:py-2.5 [&>textarea]:rounded-lg [&>textarea]:border [&>textarea]:border-slate-300 [&>textarea]:px-3 [&>textarea]:py-2.5">
        {children}
      </span>
    </label>
  );
}

export function ImageField({
  label,
  url,
  onUpload,
}: {
  label: string;
  url: string;
  onUpload: (file: File) => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-indigo-700">
        <Upload className="size-4" /> {label} (JPG/PNG/WebP, max 5 MB)
        <input
          className="hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])}
        />
      </label>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={label}
          className="mt-3 max-h-48 rounded-lg object-contain"
        />
      )}
    </div>
  );
}

