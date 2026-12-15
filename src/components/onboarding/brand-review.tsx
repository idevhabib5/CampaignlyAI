"use client";

import { useEffect, useState, useRef } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { fetchAuthed } from "@/lib/auth-fetch";

type Suggestion = { logoUrl: string; brandColors: { primary: string } | null };

export function BrandReview({
  website,
  logo,
  auto,
  onConfirm,
}: {
  website: string;
  logo: string;
  auto: boolean;
  onConfirm: (url: string, colour?: string) => void;
}) {
  const [address, setAddress] = useState(website || logo);
  const [pending, setPending] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const [accepted, setAccepted] = useState(false);
  const current = useRef<AbortController | null>(null);
  const preview = pending?.logoUrl || logo;
  const colour = pending?.brandColors?.primary;

  async function analyse(source: string | File) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setPending(null);
    setError("");
    setBusy(true);
    setAccepted(false);
    setFailed("");
    try {
      let options: RequestInit;
      if (typeof source === "string") {
        options = {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: source.trim() }),
        };
      } else {
        const form = new FormData();
        form.append("file", source);
        form.append("draftOnly", "1");
        options = { body: form };
      }
      const response = await fetchAuthed("/api/onboarding/logo", {
        method: "POST",
        ...options,
        signal: controller.signal,
        onUnauthorized: () => {
          if (!controller.signal.aborted) window.location.replace("/login");
        },
      });
      if (response.status === 401) return;
      const result = await response.json();
      if (!response.ok || !result.logoUrl) throw Error();
      if (!controller.signal.aborted) setPending(result);
    } catch {
      if (!controller.signal.aborted)
        setError(
          typeof source === "string"
            ? "No usable logo found. Try a direct image link or upload a PNG, JPEG or WebP."
            : "Couldn’t read this upload. Try a PNG, JPEG or WebP under 8 MB.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const initial = useRef(auto ? website : "");
  useEffect(() => {
    const timer = setTimeout(() => {
      if (initial.current) void analyse(initial.current);
    }, 300);
    return () => {
      clearTimeout(timer);
      current.current?.abort();
    };
  }, []);
  function apply(useColour: boolean) {
    if (!pending) return;
    onConfirm(pending.logoUrl, useColour ? colour : undefined);
    setAccepted(true);
    setPending(null);
  }
  return (
    <div className="space-y-3">
      <label htmlFor="brand-address" className="label">
        Business website or direct logo URL
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="brand-address"
          className="input min-w-0 flex-1 basis-48"
          value={address}
          placeholder="https://yourbusiness.com"
          onChange={(e) => {
            initial.current = "";
            current.current?.abort();
            setBusy(false);
            setAddress(e.target.value);
            setPending(null);
            setError("");
            setAccepted(false);
          }}
        />
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !address.trim()}
          onClick={() => {
            initial.current = "";
            void analyse(address);
          }}
        >
          Find logo
        </button>
      </div>
      {busy && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-teal-800"
        >
          <LoaderCircle size={16} className="motion-safe:animate-spin" />
          Checking the logo and its main colour…
        </p>
      )}
      {error && (
        <p role="status" className="text-sm text-amber-800">
          {error}
        </p>
      )}
      {preview && (
        <div className="space-y-3 rounded-2xl border border-teal-900/10 bg-teal-50/60 p-4">
          <div className="flex items-center gap-4">
            {failed !== preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={preview}
                src={preview}
                referrerPolicy="no-referrer"
                alt="Business logo preview"
                className="h-16 w-16 shrink-0 rounded-xl border bg-white object-contain p-1"
                onError={() => setFailed(preview)}
                onLoad={() => setLoaded(preview)}
              />
            )}
            <div className="min-w-0 text-sm">
              {failed === preview ? (
                <p role="status">
                  This logo can’t be displayed. Try another link or upload a
                  file.
                </p>
              ) : (
                <>
                  <strong className="text-teal-950">
                    {pending
                      ? "Is this your logo and main colour?"
                      : accepted
                        ? "Logo confirmed"
                        : "Current logo"}
                  </strong>
                  {colour && (
                    <p className="mt-2 flex items-center gap-2">
                      <span
                        className="h-6 w-6 rounded-full border border-black/10"
                        style={{ backgroundColor: colour }}
                      />
                      <code>{colour}</code>
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          {pending ? (
            <>
              <p className="text-xs text-slate-600">
                Only approved changes enter your draft. Your accent colour stays
                the same.
              </p>
              <div className="flex flex-wrap gap-2">
                {colour && (
                  <button
                    type="button"
                    disabled={failed === preview || loaded !== preview}
                    className="btn-primary"
                    onClick={() => apply(true)}
                  >
                    <Check size={16} />
                    Use logo &amp; colour
                  </button>
                )}
                <button
                  type="button"
                  disabled={failed === preview || loaded !== preview}
                  className="btn-secondary"
                  onClick={() => apply(false)}
                >
                  Use logo only
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPending(null)}
                >
                  Dismiss
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="text-sm font-medium text-teal-800 underline"
              onClick={() => {
                onConfirm("");
                setAccepted(false);
              }}
            >
              Remove logo
            </button>
          )}
        </div>
      )}
      <label className="block text-sm font-medium">
        Or upload a logo
        <input
          type="file"
          className="mt-2 block w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-teal-800"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              initial.current = "";
              void analyse(file);
            }
            e.target.value = "";
          }}
        />
      </label>
      <p className="text-xs text-slate-500">PNG, JPEG or WebP · Up to 8 MB</p>
    </div>
  );
}
