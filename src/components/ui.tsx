"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  Megaphone,
  Users,
  MessageCircle,
  ImageIcon,
  CreditCard,
  Settings,
  Bell,
  LogOut,
  Link2,
  Shield,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";

const ownerLinks = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/ads", label: "Ads", icon: Sparkles },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/dashboard/media", label: "Media", icon: ImageIcon },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/dashboard/meta", label: "Meta", icon: Link2 },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

const adminLinks = [
  { href: "/admin", label: "Operations", icon: Shield },
  { href: "/dashboard", label: "Owner view", icon: LayoutDashboard },
];

const SIDEBAR_KEY = "campaignly-sidebar-collapsed";

export function DashboardShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { name: string; email: string; role: string; businessName?: string | null };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const links = user.role === "ADMIN" && pathname.startsWith("/admin") ? adminLinks : ownerLinks;

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored === "1") setCollapsed(true);
  }, []);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      return next;
    });
  }

  async function logout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[var(--surface)] bg-dash-grid bg-grid">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--line)] bg-[var(--aside-bg)] p-3 backdrop-blur transition-[width] duration-200 md:flex",
            collapsed ? "w-[4.5rem]" : "w-64 p-4"
          )}
        >
          <div className={cn("flex items-center gap-2", collapsed && "justify-center")}>
            <Link href="/dashboard" className="inline-flex items-center gap-2">
              <Image src="/brand/logo-mark.svg" alt="" width={28} height={28} />
              {!collapsed && (
                <span className="font-display text-xl font-semibold text-teal-900 dark:text-teal-200">
                  Campaignly<span className="text-orange-600">.AI</span>
                </span>
              )}
            </Link>
          </div>
          {!collapsed && (
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
              {user.businessName || (user.role === "ADMIN" ? "Platform Admin" : "Business workspace")}
            </p>
          )}
          <nav className="mt-8 flex flex-1 flex-col gap-1">
            {user.role === "ADMIN" && (
              <Link
                href="/admin"
                title="Admin"
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
                  collapsed && "justify-center px-2",
                  pathname.startsWith("/admin")
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-teal-50 dark:text-slate-300 dark:hover:bg-teal-950/50"
                )}
              >
                <Shield className="h-4 w-4 shrink-0" />
                {!collapsed && "Admin"}
              </Link>
            )}
            {links.map((l) => {
              const Icon = l.icon;
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  title={l.label}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                    collapsed && "justify-center px-2",
                    active
                      ? "bg-teal-700 text-white"
                      : "text-slate-600 hover:bg-teal-50 dark:text-slate-300 dark:hover:bg-teal-950/50"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && l.label}
                </Link>
              );
            })}
          </nav>
          <button
            onClick={logout}
            title="Log out"
            className={cn("btn-secondary mt-4 w-full", collapsed ? "justify-center px-2" : "justify-start")}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && "Log out"}
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--line)] bg-[var(--header-bg)] px-4 backdrop-blur md:px-6">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="hidden rounded-lg p-2 text-slate-600 hover:bg-teal-50 dark:text-slate-300 dark:hover:bg-teal-950/40 md:inline-flex"
                onClick={toggleSidebar}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
              </button>
              <div className="md:hidden">
                <Link href="/dashboard" className="inline-flex items-center gap-2">
                  <Image src="/brand/logo-mark.svg" alt="" width={24} height={24} />
                  <span className="font-display text-lg font-semibold text-teal-900 dark:text-teal-200">
                    Campaignly.AI
                  </span>
                </Link>
              </div>
              <div className="hidden text-sm text-slate-500 dark:text-slate-400 md:block">
                Signed in as <span className="font-medium text-slate-800 dark:text-slate-200">{user.name}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-lg p-2 text-slate-600 hover:bg-teal-50 dark:text-slate-300 dark:hover:bg-teal-950/40"
                onClick={toggleTheme}
                aria-label="Toggle dark mode"
              >
                {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              <Link
                href="/dashboard"
                className="relative rounded-lg p-2 hover:bg-teal-50 dark:hover:bg-teal-950/40 md:hidden"
              >
                <LayoutDashboard className="h-5 w-5 text-teal-800 dark:text-teal-300" />
              </Link>
              <Link
                href="/dashboard/settings"
                className="relative rounded-lg p-2 hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                <Bell className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              </Link>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
            </div>
          </header>

          <div className="flex gap-2 overflow-x-auto border-b border-[var(--line)] bg-[var(--card)] px-3 py-2 md:hidden">
            {ownerLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold",
                  pathname === l.href
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {l.label}
              </Link>
            ))}
          </div>

          <main className="flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-teal-950 dark:text-teal-100">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div className="mt-2 font-display text-3xl font-semibold text-teal-950 dark:text-teal-100">
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
      <h3 className="font-display text-xl font-semibold text-teal-950 dark:text-teal-100">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    ACTIVE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    PAUSED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    READY: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
    SUBMITTED: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    PENDING_REVIEW: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    STOPPED: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
    REJECTED: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
    FAILED: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    CONNECTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    DISCONNECTED: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    RECONNECT_REQUIRED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    COMPLETED: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
    NEW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    NURTURING: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    QUALIFIED: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
    CONVERSION_READY: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
    CONVERTED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    LOST: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    TRIALING: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    AI_ACTIVE: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
    MANUAL: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  };
  return (
    <span className={cn("badge", map[status] || "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300")}>
      {status.replaceAll("_", " ")}
    </span>
  );
}
