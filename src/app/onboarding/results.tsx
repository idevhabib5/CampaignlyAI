"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import type { z } from "zod";
import type { workspaceSchema } from "@/lib/services/onboarding/workspace";
import { fetchAuthed } from "@/lib/auth-fetch";

type Payload = z.infer<typeof workspaceSchema>;
export type Workspace = Pick<Payload, "confirmed"> &
  Partial<Pick<Payload, "reply" | "ad" | "removed">> & {
    business: NonNullable<Payload["business"]>;
  };
export async function request(
  body?: unknown,
  endpoint = "/api/onboarding/workspace",
  method = "POST",
) {
  const res = await fetchAuthed(
    endpoint,
    body
      ? {
          method,
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45000),
        }
      : {},
  );
  if (res.status === 401) {
    throw Error("Please sign in to continue.");
  }
  const data = await res.json();
  if (!res.ok)
    throw Error(
      res.status === 503
        ? "Your workspace is still preparing. Please try again."
        : res.status >= 500
          ? "This service is unavailable. Please try again."
          : data.error || "Please check your details.",
    );
  return data;
}

export function Results({ workspace: w }: { workspace: Workspace }) {
  const b = w.business;
  const [ad, setAd] = useState(w.ad);
  const [reply, setReply] = useState(w.reply);
  const [example, setExample] = useState("");
  const [removed, setRemoved] = useState(w.removed);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errors, setErrors] = useState({ ad: "", reply: "", edit: "" });
  const started = useRef(false);
  async function run(action: "ad" | "reply") {
    setErrors((prev) => ({ ...prev, [action]: "" }));
    try {
      const result = await request({ action });
      if (action === "ad") {
        setAd(result.ad);
        setRemoved(result.removed);
      } else if (result.reply) setReply(result.reply);
      else {
        setExample(result.example);
        throw Error("Preview unavailable");
      }
    } catch {
      setErrors((prev) => ({
        ...prev,
        [action]:
          action === "ad"
            ? "We couldn’t prepare your draft. Your complimentary ad is still available."
            : "AI reply unavailable. Retry when you’re ready.",
      }));
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!w.confirmed) return;
    if (!w.ad && !w.removed) void run("ad");
    if (!w.reply) void run("reply");
  }, [w]);
  function retry(key: "ad" | "reply") {
    return errors[key] ? (
      <div role="status" className="mt-4 text-sm text-amber-800">
        {errors[key]}{" "}
        <button className="underline" onClick={() => run(key)}>
          Retry {key}
        </button>
      </div>
    ) : (
      <p className="mt-4 animate-pulse text-sm text-teal-800" role="status">
        Preparing your {key}…
      </p>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-teal-700">
            <CheckCircle2 size={18} /> Profile saved
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-teal-950">
            Your workspace is ready
          </h1>
        </div>
        <Link className="btn-primary" href="/dashboard">
          Open dashboard <ArrowRight size={17} />
        </Link>
      </div>
      <section className="card mt-6 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              Marketing profile
            </p>
            <h2 className="mt-1 text-xl font-semibold">{b.businessName}</h2>
          </div>
          <Link
            href="/dashboard/settings"
            className="text-sm font-medium text-teal-800 underline"
          >
            Edit profile
          </Link>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {b.category} · {b.location} · {b.brandTone} tone
        </p>
        <p className="mt-3">{b.services}</p>
        <p className="mt-2 text-xs text-slate-500">
          This account is linked to this business. Update services and branding in Settings;
          business name or website domain corrections require review.
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Audience: {b.targetAudience}
        </p>
      </section>
      {w.confirmed ? (
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <section id="draft" className="card min-w-0 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-teal-950">
              <Sparkles size={19} /> Complimentary ad
            </h2>
            {removed ? (
              <p className="mt-4">This draft was deleted.</p>
            ) : ad ? (
              <>
                <p className="my-3 text-xs font-semibold text-teal-700">
                  Private draft · No credits used
                </p>
                {editing ? (
                  <form
                    className="space-y-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const values = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      setSaving(true);
                      try {
                        const data = await request(
                          { id: ad.id, ...values },
                          "/api/ads/variations",
                          "PATCH",
                        );
                        setAd(data.creative);
                        setEditing(false);
                        setSaved(true);
                      } catch {
                        setErrors((p) => ({
                          ...p,
                          edit: "Could not save edits. Please retry.",
                        }));
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <label className="block">
                      Headline
                      <input
                        name="headline"
                        className="input"
                        required
                        defaultValue={ad.headline}
                      />
                    </label>
                    <label className="block">
                      Ad copy
                      <textarea
                        name="primaryText"
                        className="input"
                        rows={5}
                        required
                        defaultValue={ad.primaryText}
                      />
                    </label>
                    <label className="block">
                      Description
                      <input
                        name="description"
                        className="input"
                        defaultValue={ad.description || ""}
                      />
                    </label>
                    <label className="block">
                      Call to action
                      <input
                        name="cta"
                        className="input"
                        required
                        defaultValue={ad.cta}
                      />
                    </label>
                    {errors.edit && <p role="alert">{errors.edit}</p>}
                    <button disabled={saving} className="btn-primary">
                      Save changes
                    </button>{" "}
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setEditing(false)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <h3 className="text-lg font-semibold">{ad.headline}</h3>
                    <p className="my-3 whitespace-pre-line text-sm">
                      {ad.primaryText}
                    </p>
                    <p className="text-sm text-slate-600">{ad.description}</p>
                    <p className="my-3 text-sm font-medium">{ad.cta}</p>
                    {ad.complianceStatus !== "pass" && (
                      <p className="mb-2 text-sm text-amber-800">
                        Check the wording before using this draft.
                      </p>
                    )}
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        setEditing(true);
                        setSaved(false);
                      }}
                    >
                      Edit draft
                    </button>
                    {saved && <span role="status"> Saved</span>}
                  </>
                )}
              </>
            ) : (
              retry("ad")
            )}
          </section>
          <section id="preview" className="card min-w-0 overflow-hidden">
            <h2 className="flex items-center gap-2 bg-[var(--brand)] p-5 font-semibold text-white">
              <MessageCircle size={19} /> WhatsApp preview
            </h2>
            <div className="space-y-4 bg-[#e8f0ee] p-5 text-sm">
              <p className="mr-6 rounded-xl rounded-bl-sm bg-white p-3">
                Hi! What do you offer and where are you based?
              </p>
              {(reply || example) && (
                <div className="ml-6 rounded-xl rounded-br-sm bg-[#cfe8e4] p-3">
                  <b className="block text-xs text-teal-800">
                    {reply ? "AI assistant" : "Example · AI offline"}
                  </b>
                  {reply || example}
                </div>
              )}
              {!reply && retry("reply")}
            </div>
            <p className="p-5 text-sm text-slate-600">
              Sample conversation only. No messages were sent or scheduled.
            </p>
          </section>
        </div>
      ) : (
        <div className="card mt-5 p-5">
          You’ve already set up your business.{" "}
          <Link href="/dashboard/ads" className="underline">
            Create an ad
          </Link>
        </div>
      )}
    </>
  );
}
