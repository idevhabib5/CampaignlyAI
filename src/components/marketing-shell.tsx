"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

const links = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#platform", label: "Platform" },
  { href: "/#industries", label: "Industries" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#resources", label: "Free assessment" },
];

export function BrandMark({
  className = "",
  showWordmark = true,
  size = 32,
}: {
  className?: string;
  showWordmark?: boolean;
  size?: number;
}) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <Image
        src="/brand/logo-mark.svg"
        alt=""
        width={size}
        height={size}
        className="shrink-0"
        priority
      />
      {showWordmark && (
        <span className="font-display text-lg font-semibold tracking-tight text-teal-900 sm:text-2xl">
          Campaignly<span className="text-orange-600">.AI</span>
        </span>
      )}
    </span>
  );
}

export function MarketingNav() {
  const [open, setOpen] = useState(false);

  function close() {
    setOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-teal-900/10 bg-[#ecfdf5]/95 backdrop-blur-md">
      <div className="relative mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
        <Link href="/" aria-label="Campaignly.AI home" className="relative z-10 min-w-0" onClick={close}>
          <BrandMark size={28} />
        </Link>
        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-4 whitespace-nowrap lg:flex xl:gap-7">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-slate-600 transition hover:text-teal-800"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="relative z-10 flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link href="/login" className="btn-ghost hidden sm:inline-flex">
            Log in
          </Link>
          <Link
            href="/register"
            className="btn-primary hidden rounded-full px-3 py-2 text-xs sm:inline-flex sm:px-4 sm:text-sm md:px-4"
          >
            <span className="hidden md:inline">Start free trial</span>
            <span className="md:hidden">Trial</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-teal-900 hover:bg-teal-100 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-teal-900/10 bg-white lg:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3 sm:px-6">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={close}
                className="rounded-xl px-3 py-3 text-sm font-medium text-teal-950 hover:bg-teal-50"
              >
                {l.label}
              </Link>
            ))}
            <Link
              href="/login"
              onClick={close}
              className="rounded-xl px-3 py-3 text-sm font-medium text-teal-950 hover:bg-teal-50 sm:hidden"
            >
              Log in
            </Link>
            <Link
              href="/register"
              onClick={close}
              className="btn-primary mt-2 w-full rounded-full"
            >
              Start free trial <ArrowRight className="h-4 w-4" />
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="border-t border-[var(--line)] bg-teal-950 text-teal-50">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image src="/brand/logo-mark.svg" alt="" width={28} height={28} />
            <span className="font-display text-xl font-semibold">
              Campaignly<span className="text-orange-400">.AI</span>
            </span>
          </Link>
          <p className="mt-3 max-w-md text-sm text-teal-100/80">
            AI-powered advertising, lead management and WhatsApp follow-ups for local businesses.
          </p>
          <p className="mt-2 text-xs text-teal-200/70">From your first ad to your next customer.</p>
          <form
            action="/contact"
            className="mt-6 flex w-full max-w-sm overflow-hidden rounded-full border border-teal-700/60 bg-teal-900/40"
          >
            <input
              type="email"
              name="email"
              required
              placeholder="Email for updates"
              className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm text-teal-50 placeholder:text-teal-200/50 outline-none"
              aria-label="Email for updates"
            />
            <button
              type="submit"
              className="shrink-0 bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-white hover:bg-orange-500 sm:px-4"
            >
              Subscribe
            </button>
          </form>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
          <div>
            <div className="text-sm font-semibold">Platform</div>
            <div className="mt-3 flex flex-col gap-2 text-sm text-teal-100/80">
              <Link href="/#ai-ads">AI Ad Generator</Link>
              <Link href="/#ai-ads">Ad Research</Link>
              <Link href="/#how-it-works">Campaign Planning</Link>
              <Link href="/#leads">Lead Management</Link>
              <Link href="/#whatsapp">WhatsApp AI Assistant</Link>
              <Link href="/#pricing">Pricing</Link>
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold">Solutions</div>
            <div className="mt-3 flex flex-col gap-2 text-sm text-teal-100/80">
              <Link href="/#industries">Beauty &amp; Wellness</Link>
              <Link href="/#industries">Real Estate</Link>
              <Link href="/#industries">Professional Services</Link>
              <Link href="/#industries">Restaurants &amp; Hospitality</Link>
              <Link href="/#industries">Fitness &amp; Studios</Link>
              <Link href="/#industries">Home Services</Link>
              <Link href="/#industries">Healthcare &amp; Dental</Link>
              <Link href="/#industries">Education &amp; Coaching</Link>
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold">Resources</div>
            <div className="mt-3 flex flex-col gap-2 text-sm text-teal-100/80">
              <Link href="/blog">Blog</Link>
              <Link href="/diagnostic">Marketing Assessment</Link>
              <Link href="/#faq">FAQ</Link>
              <Link href="/contact">Contact Support</Link>
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold">Company</div>
            <div className="mt-3 flex flex-col gap-2 text-sm text-teal-100/80">
              <Link href="/about">About Campaignly</Link>
              <Link href="/contact">Contact Us</Link>
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/terms">Terms and Conditions</Link>
              <Link href="/data-deletion">Data deletion</Link>
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-teal-900 px-4 py-5 text-xs text-teal-200/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Campaignly.AI. All rights reserved.</span>
          <span className="max-w-xl leading-relaxed sm:text-right">
            Facebook, Instagram and WhatsApp are trademarks of Meta Platforms, Inc. Campaignly.AI is
            an independent platform.
          </span>
        </div>
      </div>
    </footer>
  );
}
