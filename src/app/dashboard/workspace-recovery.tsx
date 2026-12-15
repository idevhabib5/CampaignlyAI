"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function WorkspaceRecovery() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (attempt >= 3) return;
    const timer = window.setTimeout(() => {
      setAttempt(attempt + 1);
      router.refresh();
    }, 1000 * 2 ** attempt);
    return () => window.clearTimeout(timer);
  }, [attempt, router]);

  async function signOut() {
    try {
      const response = await fetch("/api/auth/session", { method: "DELETE" });
      if (!response.ok) throw new Error();
      window.location.replace("/login");
    } catch {
      setError(true);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <h1 className="font-display text-3xl text-teal-950">Campaignly.AI</h1>
      <p role="status" className="my-6 text-slate-700">
        {attempt < 3
          ? "You’re signed in. We’re trying to load your workspace."
          : "We couldn’t find your workspace. Please retry or contact support before starting onboarding again."}
      </p>
      {attempt >= 3 && (
        <button className="btn-primary" onClick={() => setAttempt(0)}>Retry</button>
      )}
      <button className="btn-ghost" onClick={signOut}>Sign out</button>
      {error && <p role="alert">Sign-out failed. Please try again.</p>}
    </main>
  );
}
