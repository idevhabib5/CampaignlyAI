"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  recipe,
  suggest,
  type Draft,
  type Recipe,
} from "@/lib/services/ads/photo";

type Props = {
  photo: string;
  source: string;
  name: string;
  accent: string | null;
  services: string[];
  draft?: Draft;
  mode: "edit" | "copy" | "review";
};
const field =
  "mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3 text-base font-normal focus:ring-2 focus:ring-teal-600";
const base = "/dashboard/draft-ads";

export function Studio({
  photo,
  source,
  name,
  accent,
  services,
  draft,
  mode,
}: Props) {
  const review = !!draft && mode === "review";
  const [edit, setEdit] = useState<Recipe | null>(
    draft ? recipe.parse(draft) : null,
  );
  const [topic, setTopic] = useState(draft?.promotion || "");
  const [asking, setAsking] = useState(!draft);
  const [original, setOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [network, setNetwork] = useState("Facebook");
  const [vertical, setVertical] = useState(false);
  const token = useRef("");
  const image = useRef<HTMLImageElement>(null);
  const storage =
    "photo-work:" + photo + ":" + (draft?.id || "new") + ":" + mode;
  useEffect(() => {
    if (review) return;
    try {
      const cached = sessionStorage.getItem(storage);
      if (cached) {
        const data = JSON.parse(cached);
        const restored = recipe.parse(data.edit);
        if (restored.photo === photo) {
          setEdit(restored);
          setTopic(restored.promotion);
          setAsking(false);
          token.current = data.requestId;
        }
      }
    } catch {
      /* Browser storage is optional. */
    }
  }, [storage, review, photo]);
  useEffect(() => {
    if (!edit || review) return;
    token.current ||= crypto.randomUUID();
    try {
      sessionStorage.setItem(
        storage,
        JSON.stringify({ edit, requestId: token.current }),
      );
    } catch {
      /* Saving to the server still works. */
    }
  }, [edit, storage, review]);
  useEffect(() => {
    const el = image.current;
    if (el?.complete && el.naturalWidth) {
      setLoaded(true);
      setVertical(el.naturalHeight > el.naturalWidth);
    }
  }, [asking]);
  function change(patch: Partial<Recipe>) {
    setOriginal(false);
    setError("");
    setEdit((current) => (current ? { ...current, ...patch } : current));
  }
  async function save(copy = false) {
    if (!edit || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/draft-ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...edit,
          previous: copy || mode === "copy" ? null : draft?.id || null,
          requestId: token.current || crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Unable to save this ad.");
      try {
        sessionStorage.removeItem(storage);
      } catch {}
      window.location.replace(base + "?id=" + data.id);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Save failed. Please retry.");
    }
  }
  const back = (
    <Link
      className="text-sm font-semibold text-teal-800"
      href={draft ? base : "/dashboard/media"}
    >
      ← {draft ? "Draft Ads" : "Media library"}
    </Link>
  );
  if (asking || !edit)
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {back}
        <div className="card grid overflow-hidden md:grid-cols-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="h-full max-h-64 w-full bg-slate-100 object-contain md:max-h-[32rem]"
            src={source}
            alt="Selected original photo"
          />
          <form
            className="space-y-5 p-6 md:p-9"
            onSubmit={(e) => {
              e.preventDefault();
              const next = suggest(photo, topic.trim(), name, accent);
              setEdit(
                edit
                  ? {
                      ...edit,
                      promotion: next.promotion,
                      headline: next.headline,
                      primaryText: next.primaryText,
                    }
                  : next,
              );
              setOriginal(false);
              setAsking(false);
            }}
          >
            <p className="text-xs font-bold tracking-widest text-teal-700">
              PHOTO AD · {name}
            </p>
            <h1 className="text-3xl font-semibold">
              <label htmlFor="topic">What would you like to promote?</label>
            </h1>
            <input
              id="topic"
              className={field}
              maxLength={120}
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="A service, product or offer"
            />
            <div className="flex flex-wrap gap-2">
              {[...new Set([name, ...services])].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTopic(s.slice(0, 120))}
                  className="rounded-full bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800"
                >
                  {s === name ? "My business" : s}
                </button>
              ))}
            </div>
            <p className="text-sm text-slate-600">
              {edit
                ? "This replaces your headline and text. Your photo edits stay in place."
                : "We’ll suggest a square crop and editable copy. You can compare with the original before saving."}
            </p>
            <button className="btn-primary w-full" disabled={!topic.trim()}>
              Prepare preview →
            </button>
            {edit && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setTopic(edit.promotion);
                  setAsking(false);
                }}
              >
                Cancel
              </button>
            )}
          </form>
        </div>
      </div>
    );
  const ig = network === "Instagram";
  const text = (
    <p className="whitespace-pre-wrap break-words px-4 py-3 text-sm leading-relaxed">
      {edit.primaryText}
    </p>
  );
  const ready = loaded && !failed && (!review || draft?.url);
  return (
    <div className="space-y-5">
      {back}
      <header>
        <h1 className="text-3xl font-bold">
          {review
            ? "Ad preview"
            : mode === "copy"
              ? "Duplicate ad"
              : "Review your ad"}
        </h1>
        <p className="mt-2 text-slate-600">
          {review
            ? "Saved in Draft Ads · Version " +
              draft.revision +
              " · Unpublished"
            : "Adjust your photo and copy. Your original stays unchanged."}
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.85fr)]">
        <section
          id="audience"
          className="min-w-0 scroll-mt-20 rounded-3xl border border-teal-100 bg-teal-50/60 p-3 sm:p-6 lg:sticky lg:top-4"
          aria-label="Audience preview"
        >
          <div className="mx-auto mb-4 flex flex-wrap max-w-md items-center justify-center gap-2">
            {["Facebook", "Instagram"].map((n) => (
              <button
                key={n}
                aria-pressed={network === n}
                onClick={() => setNetwork(n)}
                className={
                  "rounded-full px-4 py-2 text-sm font-semibold " +
                  (network === n ? "bg-teal-800 text-white" : "text-teal-900")
                }
              >
                {n} feed
              </button>
            ))}
          </div>
          <article className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
            <div className="flex items-center gap-3 px-4 pt-4 pb-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-800 font-bold text-white">
                {(draft?.name || name)[0]}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{draft?.name || name}</p>
                <p className="text-xs text-slate-500">Sponsored</p>
              </div>
            </div>
            {!ig && text}
            <div className="relative aspect-square bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={image}
                src={review ? draft?.url || undefined : source}
                alt={original ? "Original photo" : "Ad photo"}
                className="size-full"
                style={{
                  objectFit: original || edit.fit ? "contain" : "cover",
                  objectPosition: original
                    ? "center"
                    : edit.position + "% " + edit.position + "%",
                }}
                onLoad={(e) => {
                  setLoaded(true);
                  setVertical(
                    e.currentTarget.naturalHeight >
                      e.currentTarget.naturalWidth,
                  );
                }}
                onError={() => setFailed(true)}
              />
              {!review && !original && edit.accent && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2.963%]"
                  style={{ background: edit.accent }}
                />
              )}
              {(failed || (review && !draft?.url)) && (
                <p
                  role="alert"
                  className="absolute inset-0 grid place-items-center bg-white"
                >
                  Photo unavailable. Reload or choose another photo.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 bg-slate-100 p-4">
              <strong className="min-w-0 break-words text-sm">
                {edit.headline}
              </strong>
              <span className="shrink-0 rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold">
                {edit.cta}
              </span>
            </div>
            {ig && text}
          </article>
          {!review && (
            <a
              className="mt-3 block text-center text-sm font-semibold text-teal-800 lg:hidden"
              href="#controls"
            >
              Edit photo and copy ↓
            </a>
          )}
          <p className="mt-3 text-center text-xs text-slate-600">
            {original
              ? "Original photo · comparison only"
              : "Square feed simulation · Actual layout may vary"}
          </p>
        </section>
        {review ? (
          <section className="card space-y-5 p-6">
            <p className="text-xs font-bold tracking-wider text-teal-700">
              SAVED DRAFT
            </p>
            <h2 className="break-words text-xl font-semibold">
              {edit.promotion}
            </h2>
            <p className="text-sm">
              Internal copy check · {draft.status}. Meta makes the final
              decision.
            </p>
            <p className="text-sm text-slate-600">
              Campaign setup uses this version. Later edits will leave existing
              campaigns unchanged.
            </p>
            {ready && draft.status !== "fail" && (
              <Link
                className="btn-primary inline-flex"
                href={
                  "/dashboard/campaigns?creativeId=" +
                  draft.id +
                  "&mediaAssetId=" +
                  draft.mediaId
                }
              >
                Continue to campaign →
              </Link>
            )}
            <div className="flex flex-wrap gap-3">
              <Link
                className="btn-secondary"
                href={"?id=" + draft.id + "&edit=1"}
              >
                Edit ad
              </Link>
              <Link
                className="btn-secondary"
                href={"?id=" + draft.id + "&copy=1"}
              >
                Duplicate
              </Link>
            </div>
          </section>
        ) : (
          <fieldset
            id="controls"
            disabled={busy}
            className="card min-w-0 space-y-5 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Photo</h2>
              <button
                className="text-sm font-semibold text-teal-800"
                onClick={() => {
                  setOriginal(!original);
                  if (window.innerWidth < 1024)
                    document.getElementById("audience")?.scrollIntoView();
                }}
              >
                {original ? "Show edited photo" : "Compare original"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[false, true].map((fit) => (
                <button
                  key={String(fit)}
                  aria-pressed={edit.fit === fit}
                  className={edit.fit === fit ? "btn-primary" : "btn-secondary"}
                  onClick={() => change({ fit })}
                >
                  {fit ? "Fit whole photo" : "Fill square"}
                </button>
              ))}
            </div>
            {!edit.fit && (
              <label className="block text-sm font-medium">
                Move photo {vertical ? "up or down" : "left or right"}
                <input
                  className="mt-3 block w-full accent-teal-700"
                  type="range"
                  value={edit.position}
                  onChange={(e) => change({ position: Number(e.target.value) })}
                />
              </label>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  className="accent-teal-700"
                  type="checkbox"
                  checked={!!edit.accent}
                  onChange={(e) =>
                    change({
                      accent: e.target.checked ? accent || "#0f766e" : null,
                    })
                  }
                />
                Accent stripe
              </label>
              {edit.accent && (
                <input
                  aria-label="Accent color"
                  type="color"
                  value={edit.accent}
                  onChange={(e) => change({ accent: e.target.value })}
                />
              )}
              <button
                className="ml-auto text-sm text-teal-800 underline"
                onClick={() => change({ fit: false, position: 50, accent })}
              >
                Reset photo
              </button>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-5">
              <h2 className="text-xl font-semibold">Ad copy</h2>
              <button
                className="text-sm font-semibold text-teal-800"
                onClick={() => setAsking(true)}
              >
                Change promotion
              </button>
            </div>
            <label className="block text-sm font-medium">
              Headline
              <input
                className={field}
                maxLength={150}
                value={edit.headline}
                onChange={(e) => change({ headline: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Primary text
              <textarea
                className={field}
                rows={4}
                maxLength={2000}
                value={edit.primaryText}
                onChange={(e) => change({ primaryText: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Call to action
              <select
                className={field}
                value={edit.cta}
                onChange={(e) =>
                  change({ cta: e.target.value as Recipe["cta"] })
                }
              >
                {["Learn More", "Sign Up", "Book Now", "Contact Us"].map(
                  (c) => (
                    <option key={c}>{c}</option>
                  ),
                )}
              </select>
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <a
              href="#audience"
              className="btn-secondary block w-full text-center lg:hidden"
            >
              View updated preview ↑
            </a>
            <button
              className="btn-primary w-full"
              disabled={!ready || original || !recipe.safeParse(edit).success}
              onClick={() => save()}
            >
              {busy
                ? "Saving…"
                : original
                  ? "Show edited photo to save"
                  : "Save to Draft Ads"}
            </button>
            {draft && mode === "edit" && (
              <button
                className="btn-secondary w-full"
                disabled={!ready || original || !recipe.safeParse(edit).success}
                onClick={() => save(true)}
              >
                Save as a separate ad
              </button>
            )}
          </fieldset>
        )}
      </div>
    </div>
  );
}
