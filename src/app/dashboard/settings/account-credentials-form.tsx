"use client";

import { FormEvent, useState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth-constants";

type Props = {
  initialName: string;
  email: string;
};

export function AccountCredentialsForm({ initialName, email }: Props) {
  const [name, setName] = useState(initialName);
  const [namePassword, setNamePassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  async function onUpdateName(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileErr("");
    setProfileMsg("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          name,
          currentPassword: namePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setProfileMsg("Name updated.");
      setNamePassword("");
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingProfile(false);
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    setSavingPw(true);
    setPwErr("");
    setPwMsg("");
    if (newPassword !== confirmPassword) {
      setPwErr("New passwords do not match");
      setSavingPw(false);
      return;
    }
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password change failed");
      setPwMsg("Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : "Password change failed");
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="card space-y-8 p-5">
      <div>
        <h2 className="font-semibold text-teal-950">Account credentials</h2>
        <p className="mt-1 text-xs text-slate-500">
          Changing your name or password requires your current password.
        </p>
      </div>

      <form onSubmit={onUpdateName} className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-800">Display name</h3>
        {profileErr && (
          <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{profileErr}</div>
        )}
        {profileMsg && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {profileMsg}
          </div>
        )}
        <div>
          <label className="label" htmlFor="acct-email">
            Email
          </label>
          <input id="acct-email" className="input bg-slate-50" value={email} disabled readOnly />
        </div>
        <div>
          <label className="label" htmlFor="acct-name">
            Name
          </label>
          <input
            id="acct-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
          />
        </div>
        <div>
          <label className="label" htmlFor="acct-name-pw">
            Current password
          </label>
          <input
            id="acct-name-pw"
            className="input"
            type="password"
            value={namePassword}
            onChange={(e) => setNamePassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>
        <button className="btn-primary" disabled={savingProfile}>
          {savingProfile ? "Saving..." : "Update name"}
        </button>
      </form>

      <form onSubmit={onChangePassword} className="space-y-3 border-t border-[var(--line)] pt-6">
        <h3 className="text-sm font-semibold text-slate-800">Change password</h3>
        <p className="text-xs text-slate-500">
          Password must be at least {MIN_PASSWORD_LENGTH} characters. Google sign-in users who never
          set a password can use{" "}
          <a href="/forgot-password" className="font-semibold text-teal-700 underline">
            forgot password
          </a>{" "}
          to set one.
        </p>
        {pwErr && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pwErr}</div>}
        {pwMsg && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{pwMsg}</div>
        )}
        <div>
          <label className="label" htmlFor="acct-cur-pw">
            Current password
          </label>
          <input
            id="acct-cur-pw"
            className="input"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>
        <div>
          <label className="label" htmlFor="acct-new-pw">
            New password
          </label>
          <input
            id="acct-new-pw"
            className="input"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
          />
        </div>
        <div>
          <label className="label" htmlFor="acct-confirm-pw">
            Confirm new password
          </label>
          <input
            id="acct-confirm-pw"
            className="input"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
          />
        </div>
        <button className="btn-primary" disabled={savingPw}>
          {savingPw ? "Updating..." : "Change password"}
        </button>
      </form>
    </div>
  );
}
