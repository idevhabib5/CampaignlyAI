"use client";

import Image from "next/image";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  LogOut,
  Link2,
  Shield,
  PanelLeftClose,
  PanelLeft,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notification-bell";


type DashboardUser = { name: string; email: string; role: string; businessName?: string | null };

type DashboardChromeValue = {
  collapsed: boolean;
  toggleSidebar: () => void;
  user: DashboardUser;
  logout: () => Promise<void>;
};

const DashboardChromeContext = createContext<DashboardChromeValue | null>(null);

export function useDashboardChrome() {
  const ctx = useContext(DashboardChromeContext);
  if (!ctx) {
    throw new Error("useDashboardChrome must be used within DashboardShell");
  }
  return ctx;
}

export function ProfileMenu({
  user,
  logout,
  variant = "light",
}: {
  user: DashboardUser;
  logout: () => Promise<void>;
  variant?: "light" | "brand";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition",
          variant === "brand"
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-teal-700 text-white hover:ring-2 hover:ring-teal-200"
        )}
        aria-label="Account menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {user.name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--line)] bg-white py-1 text-teal-950 shadow-lg">
          <div className="border-b border-[var(--line)] px-3 py-2">
            <div className="truncate text-sm font-semibold">{user.name}</div>
            <div className="truncate text-xs text-teal-700/70">{user.email}</div>
          </div>
          <Link
            href="/dashboard/settings"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
            onClick={() => setOpen(false)}
          >
            <Settings className="h-4 w-4 text-[var(--brand)]" />
            Settings
          </Link>
          <Link
            href="/dashboard/billing"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
            onClick={() => setOpen(false)}
          >
            <CreditCard className="h-4 w-4 text-[var(--brand)]" />
            Billing
          </Link>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--accent)] hover:bg-orange-50"
            onClick={async () => {
              setOpen(false);
              await logout();
            }}
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

const ownerLinks = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/ads", label: "Ads", icon: Sparkles },
  { href: "/dashboard/draft-ads", label: "Draft Ads", icon: ImageIcon },
  { href: "/dashboard/ads/research", label: "Ad Intel", icon: BookOpen },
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
  user: DashboardUser;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const links = user.role === "ADMIN" && pathname.startsWith("/admin") ? adminLinks : ownerLinks;
  const [collapsed, setCollapsed] = useState(false);
  const isWhatsAppRoute = pathname.startsWith("/dashboard/whatsapp");

  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_KEY) === "1") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }, [router]);

  const chromeValue = useMemo(
    () => ({ collapsed, toggleSidebar, user, logout }),
    [collapsed, toggleSidebar, user, logout]
  );

  return (
    <DashboardChromeContext.Provider value={chromeValue}>
      <div className="min-h-screen bg-[var(--surface)] bg-dash-grid bg-grid">
        <div className="mx-auto flex min-h-screen max-w-[1440px]">
          <aside
            className={cn(
              "sticky top-2 hidden h-[calc(100vh-1rem)] shrink-0 flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white/95 shadow-sm transition-[width] duration-200 md:flex",
              collapsed ? "ml-2 mr-2 w-[4.5rem] p-3 pb-4" : "ml-2 mr-3 w-64 p-4 pb-5"
            )}
          >
            <Link
              href="/dashboard"
              className={cn("inline-flex items-center gap-2", collapsed && "justify-center")}
              title="Campaignly.AI"
            >
              <Image src="/brand/logo-mark.svg" alt="" width={28} height={28} />
              {!collapsed && (
                <span className="font-display text-xl font-semibold text-teal-900">
                  Campaignly<span className="text-orange-600">.AI</span>
                </span>
              )}
            </Link>
            {!collapsed && (
              <p className="mt-1 truncate text-xs text-slate-500">
                {user.businessName || (user.role === "ADMIN" ? "Platform Admin" : "Business workspace")}
              </p>
            )}
            <nav className="mt-8 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  title="Admin"
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
                    collapsed && "justify-center px-2",
                    pathname.startsWith("/admin")
                      ? "bg-teal-700 text-white"
                      : "text-slate-600 hover:bg-teal-50"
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
                      active ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-teal-50"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && l.label}
                  </Link>
                );
              })}
            </nav>
            <div
              className={cn(
                "mt-3 shrink-0 border-t border-[var(--line)] pt-3",
                collapsed && "pt-3"
              )}
            >
              <button
                onClick={logout}
                title="Log out"
                className={cn(
                  "btn-secondary w-full",
                  collapsed ? "justify-center px-2" : "justify-start"
                )}
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!collapsed && "Log out"}
              </button>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            {!isWhatsAppRoute && (
              <div className="px-2 pt-2 md:px-3 md:pt-3">
                <header className="flex h-14 items-center justify-between rounded-xl bg-[var(--brand)] px-3 text-white shadow-sm md:px-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      className="hidden rounded-full p-2 text-white/90 hover:bg-white/15 md:inline-flex"
                      onClick={toggleSidebar}
                      aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
                    >
                      {collapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
                    </button>
                    <div className="md:hidden">
                      <Link href="/dashboard" className="inline-flex items-center gap-2 text-white">
                        <Image src="/brand/logo-mark.svg" alt="" width={24} height={24} />
                        <span className="font-display text-lg font-semibold">Campaignly.AI</span>
                      </Link>
                    </div>
                    <div className="hidden truncate text-sm text-white/80 md:block">
                      Signed in as <span className="font-medium text-white">{user.name}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <Link
                      href="/dashboard"
                      className="relative rounded-full p-2 text-white/90 hover:bg-white/15 md:hidden"
                    >
                      <LayoutDashboard className="h-5 w-5" />
                    </Link>
                    <NotificationBell />
                    <ProfileMenu user={user} logout={logout} variant="brand" />
                  </div>
                </header>
              </div>
            )}

            <div className="flex gap-2 overflow-x-auto border-b border-[var(--line)] bg-white px-3 py-2 md:hidden">
              {ownerLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold",
                    pathname === l.href ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
                  )}
                >
                  {l.label}
                </Link>
              ))}
            </div>

            <main className={cn("flex-1 p-4 md:p-6", isWhatsAppRoute && "p-0 md:p-0")}>{children}</main>
          </div>
        </div>
      </div>
    </DashboardChromeContext.Provider>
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
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-teal-950">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2 lg:pt-1">{actions}</div>}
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
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-2 font-display text-3xl font-semibold text-teal-950">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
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
      <h3 className="font-display text-xl font-semibold text-teal-950">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    ACTIVE: "bg-emerald-100 text-emerald-800",
    PAUSED: "bg-amber-100 text-amber-800",
    DRAFT: "bg-slate-100 text-slate-700",
    READY: "bg-teal-100 text-teal-800",
    SUBMITTED: "bg-sky-100 text-sky-800",
    PENDING_REVIEW: "bg-sky-100 text-sky-800",
    STOPPED: "bg-red-100 text-red-800",
    REJECTED: "bg-red-100 text-red-800",
    FAILED: "bg-red-100 text-red-700",
    CONNECTED: "bg-emerald-100 text-emerald-800",
    DISCONNECTED: "bg-slate-100 text-slate-700",
    RECONNECT_REQUIRED: "bg-amber-100 text-amber-800",
    COMPLETED: "bg-violet-100 text-violet-800",
    NEW: "bg-slate-100 text-slate-700",
    NURTURING: "bg-sky-100 text-sky-800",
    QUALIFIED: "bg-teal-100 text-teal-800",
    CONVERSION_READY: "bg-orange-100 text-orange-800",
    CONVERTED: "bg-emerald-100 text-emerald-800",
    LOST: "bg-red-100 text-red-700",
    TRIALING: "bg-amber-100 text-amber-800",
    AI_ACTIVE: "bg-teal-100 text-teal-800",
    MANUAL: "bg-indigo-100 text-indigo-800",
  };
  return (
    <span className={cn("badge", map[status] || "bg-slate-100 text-slate-700")}>
      {status.replaceAll("_", " ")}
    </span>
  );
}
