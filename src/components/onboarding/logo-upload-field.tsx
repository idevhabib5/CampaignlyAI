"use client";

import { useRef, useState } from "react";

export function LogoUploadField({
  logoUrl,
  onLogoChange,
  onColorsFromLogo,
  colorsLocked,
  draftOnly,
}: {
  logoUrl: string;
  onLogoChange: (url: string) => void;
  onColorsFromLogo: (colors: { primary: string; secondary: string }) => void;
  /** When true, still offer a button to apply extracted colors. */
  colorsLocked?: boolean;
  draftOnly?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pendingColors, setPendingColors] = useState<{
    primary: string;
    secondary: string;
  } | null>(null);

  async function onFile(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError("");
    setPendingColors(null);
    try {
      const body = new FormData();
      body.append("file", file);
      if (draftOnly) body.append("draftOnly", "1");
      const res = await fetch("/api/onboarding/logo", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      onLogoChange(data.logoUrl);
      if (data.brandColors?.primary && data.brandColors?.secondary) {
        if (colorsLocked) {
          setPendingColors(data.brandColors);
        } else {
          onColorsFromLogo(data.brandColors);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <label className="label">Business logo</label>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-[var(--line)] bg-slate-50">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Logo preview" className="h-full w-full object-contain" />
          ) : (
            <span className="text-[10px] text-slate-400">No logo</span>
          )}
        </div>
        <div className="min-w-[200px] flex-1 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-teal-800"
            disabled={uploading}
            onChange={(e) => onFile(e.target.files?.[0] || null)}
          />
          <p className="text-[11px] text-slate-500">
            Upload JPEG/PNG/WebP (max 8MB). Colors can be pulled from the logo.
          </p>
          {uploading && <p className="text-xs font-medium text-teal-700">Uploading…</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}
          {pendingColors && (
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => {
                onColorsFromLogo(pendingColors);
                setPendingColors(null);
              }}
            >
              Use colors from logo ({pendingColors.primary} / {pendingColors.secondary})
            </button>
          )}
        </div>
      </div>
      <div>
        <label className="label">Or logo URL</label>
        <input
          className="input"
          placeholder="https://… or /uploads/…"
          value={logoUrl}
          onChange={(e) => onLogoChange(e.target.value)}
        />
      </div>
    </div>
  );
}
