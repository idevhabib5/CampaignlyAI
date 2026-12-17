"use client";
import { useEffect, useRef, useState } from "react";
import {
  colorRoles,
  swatch,
  type Identity,
  type Logo,
} from "@/lib/services/brand/identity";

type Props = {
  website: string;
  identity?: Identity;
  auto?: boolean;
  onApplying: (busy: boolean) => void;
  onChange: (identity: Identity, logo?: string, apply?: boolean) => void;
};
const pct = (n: number) => Math.round(n * 100) + "%";
export function BrandInspector({
  website,
  identity,
  auto,
  onChange,
  onApplying,
}: Props) {
  const [address, setAddress] = useState(website);
  const [result, setResult] = useState<{
    identity: Identity;
    candidates: Logo[];
  }>();
  const [selected, setSelected] = useState(-1);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const last = useRef("");
  const latest = useRef(0);
  useEffect(() => {
    setAddress(website);
    setResult(undefined);
    latest.current++;
    setBusy(false);
  }, [website]);
  async function scan(url: string) {
    const ticket = ++latest.current;
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/onboarding/brand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (ticket !== latest.current) return;
      if (!response.ok) throw Error(data.error || "Unable to read website");
      setResult(data);
      setSelected(data.candidates[0]?.confidence >= 0.55 ? 0 : -1);
    } catch (e) {
      if (ticket === latest.current)
        setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      if (ticket === latest.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!auto || !website || identity || last.current === website) return;
    const timer = setTimeout(() => {
      last.current = website;
      void scan(website);
    }, 350);
    return () => clearTimeout(timer);
  }, [auto, website, identity]);
  const profile = result?.identity || identity;
  function change(next: Identity) {
    if (result) setResult({ ...result, identity: next });
    else onChange(next);
  }
  async function apply() {
    if (!result) return;
    onApplying(true);
    setBusy(true);
    setError("");
    try {
      const candidate = result.candidates[selected];
      let logoUrl: string | undefined;
      if (candidate) {
        const form = new FormData();
        form.append(
          "file",
          await (await fetch(candidate.preview)).blob(),
          "brand-logo.png",
        );
        form.append("draftOnly", "1");
        const res = await fetch("/api/onboarding/logo", {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok || !data.logoUrl)
          throw Error(
            "Logo could not be saved. Choose Keep current logo to apply the other details.",
          );
        logoUrl = data.logoUrl;
      }
      onChange(
        {
          ...result.identity,
          logo: logoUrl
            ? {
                url: logoUrl,
                source: candidate.source,
                confidence: candidate.confidence,
              }
            : identity?.logo,
        },
        logoUrl,
        true,
      );
      setResult(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not apply selection");
    } finally {
      setBusy(false);
      onApplying(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border border-teal-100 bg-white p-4">
      <h3 className="font-semibold text-teal-950">Website brand identity</h3>
      <label className="block text-sm">
        Business website
        <input
          className="input mt-1"
          value={address}
          disabled={busy}
          placeholder="https://…"
          onChange={(e) => {
            setAddress(e.target.value);
            setResult(undefined);
          }}
        />
      </label>
      <button
        type="button"
        className="btn-secondary"
        disabled={busy || !address.trim()}
        onClick={() => scan(address)}
      >
        Extract Brand Identity
      </button>
      {busy && (
        <div role="status" className="text-sm">
          {result
            ? "Saving logo…"
            : "Checking pages, logos, colours and typography…"}
          <progress className="block w-full" aria-label="Brand analysis" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-amber-800">
          {error}
        </p>
      )}
      {profile && (
        <>
          <p className="break-words text-sm">
            {result ? "Suggested identity" : "Brand details"} ·{" "}
            {profile.pages.length} pages · {pct(profile.confidence)} extraction
            confidence
          </p>
          {profile.warnings.map((w) => (
            <p key={w} className="text-sm text-amber-800">
              {w}
            </p>
          ))}
          {result && result.candidates.length > 0 && (
            <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">
                Choose a logo
              </legend>
              {result.candidates.map((logo, i) => (
                <label key={i} className="rounded-lg border p-2 text-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logo.preview}
                    alt={logo.source}
                    className="mb-2 h-20 w-full rounded bg-slate-300 object-contain"
                  />
                  <input
                    type="radio"
                    name="brandLogo"
                    checked={selected === i}
                    onChange={() => setSelected(i)}
                  />{" "}
                  {logo.source} · {logo.width}×{logo.height} ·{" "}
                  {pct(logo.confidence)}
                </label>
              ))}
              <label className="text-sm">
                <input
                  type="radio"
                  name="brandLogo"
                  checked={selected === -1}
                  onChange={() => setSelected(-1)}
                />{" "}
                Keep current logo
              </label>
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {colorRoles.map((role) => {
              const c = profile.colors[role];
              if (!result && (role === "primary" || role === "accent"))
                return null;
              return (
                <div key={role} className="min-w-0 text-xs">
                  <label className="block capitalize">
                    {role.replace(/([A-Z])/g, " $1")} · {c?.hex || "Not found"}
                    {c ? (
                      <input
                        type="color"
                        className="block h-10 w-full"
                        value={c.hex}
                        onChange={(e) =>
                          change({
                            ...profile,
                            colors: {
                              ...profile.colors,
                              [role]: swatch(e.target.value),
                            },
                          })
                        }
                      />
                    ) : (
                      <button
                        type="button"
                        className="block text-teal-700 underline"
                        onClick={() => {
                          const hex = window.prompt(
                            "Enter a six-digit HEX colour including #",
                          );
                          if (hex && /^#[0-9a-f]{6}$/i.test(hex))
                            change({
                              ...profile,
                              colors: {
                                ...profile.colors,
                                [role]: swatch(hex),
                              },
                            });
                        }}
                      >
                        Add colour
                      </button>
                    )}
                  </label>
                  {c && (
                    <details>
                      <summary>
                        {c.source} · {pct(c.confidence)}
                      </summary>
                      <p className="break-words">
                        RGB {c.rgb.join(", ")} · {c.evidence}
                      </p>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
          {Object.entries(profile.fonts).map(([role, f]) => (
            <div key={role} className="break-words">
              <p
                style={{
                  fontFamily: f.family,
                  fontWeight: f.weight,
                  fontSize: role === "heading" ? "1.5rem" : "1rem",
                }}
              >
                {role} · {f.family}
              </p>
              <small>
                {f.origin} · {f.size} · {f.weight}
              </small>
            </div>
          ))}
          <details>
            <summary className="cursor-pointer font-medium">
              Advanced brand details
            </summary>
            <p className="text-xs">
              Previews use fonts installed in your browser. Saved website
              measurements are editable below.
            </p>
            {profile.pages.map((p) => (
              <p className="break-all text-xs" key={p}>
                {p}
              </p>
            ))}
            {Object.entries({ ...profile.fonts, design: profile.design }).map(
              ([role, values]) => (
                <fieldset key={role} className="mt-3 grid gap-2 sm:grid-cols-2">
                  <legend className="capitalize">{role}</legend>
                  {Object.entries(values).map(([k, v]) => (
                    <label className="text-xs" key={k}>
                      {k}
                      <input
                        className="input"
                        maxLength={300}
                        value={v}
                        onChange={(e) => {
                          const updated = { ...values, [k]: e.target.value };
                          change(
                            role === "design"
                              ? { ...profile, design: updated }
                              : {
                                  ...profile,
                                  fonts: {
                                    ...profile.fonts,
                                    [role]: { ...updated, origin: "Manual" },
                                  },
                                },
                          );
                        }}
                      />
                    </label>
                  ))}
                </fieldset>
              ),
            )}
          </details>
          {result && (
            <div className="flex flex-wrap gap-2">
              <button
                className="btn-primary"
                type="button"
                disabled={busy}
                onClick={apply}
              >
                Apply to profile
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={busy}
                onClick={() => setResult(undefined)}
              >
                Dismiss
              </button>
            </div>
          )}
          <p className="text-xs text-slate-600">
            {result
              ? "Apply suggestions before saving. Existing values stay in place for missing colours."
              : "Use the profile controls for primary and accent colours. Save the profile to keep your changes."}
          </p>
        </>
      )}
    </section>
  );
}
