import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  ClipboardList,
  Megaphone,
  MessageCircle,
  ScanSearch,
  Search,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";
import PricingCards from "@/components/pricing-cards";
import WhatsAppDemo from "@/components/whatsapp-demo";
import { Clock3, Gauge, Headphones } from "lucide-react";
import MarketingReadinessPreview from "@/components/marketing-readiness-preview";
import WorkflowShowcase from "@/components/workflow-showcase";

const capabilities = [
  { icon: Sparkles, label: "AI Ad Creation" },
  { icon: Search, label: "Ad Research" },
  { icon: Megaphone, label: "Campaign Planning" },
  { icon: Users, label: "Lead Management" },
  { icon: MessageCircle, label: "WhatsApp Automation" },
  { icon: BarChart3, label: "Performance Insights" },
];

const howSteps = [
  {
    step: "01",
    title: "Set up your profile",
    body: "Add your services, offers, audience and brand voice.",
  },
  {
    step: "02",
    title: "Draft your ad",
    body: "Compare AI-generated headlines, ad copy and calls to action before you publish.",
  },
  {
    step: "03",
    title: "Organise your leads",
    body: "See who enquired, what they asked and when to follow up.",
  },
  {
    step: "04",
    title: "Follow up on WhatsApp",
    body: "Let AI answer common questions and flag buying interest. Take over at any time.",
  },
];

const industries = [
  {
    title: "Health, Beauty & Wellness",
    body: "Promote treatments, introduce special offers and follow up with customers interested in booking an appointment.",
  },
  {
    title: "Real Estate & Property",
    body: "Showcase property listings, organise buyer enquiries and follow up with potential clients about inspections.",
  },
  {
    title: "Legal & Professional Services",
    body: "Promote your professional services, organise consultation requests and manage initial customer enquiries.",
  },
  {
    title: "Restaurants & Hospitality",
    body: "Advertise seasonal offers, special events and dining experiences while managing customer questions.",
  },
  {
    title: "Fitness & Studios",
    body: "Promote memberships, introductory classes and training programmes with personalised follow-ups.",
  },
  {
    title: "Home Services",
    body: "Generate enquiries for local services, manage quote requests and follow up with prospective customers.",
  },
  {
    title: "Healthcare & Dental",
    body: "Share information about available services and organise general appointment enquiries for staff follow-up.",
  },
  {
    title: "Education & Coaching",
    body: "Promote courses, answer introductory questions and follow up with prospective students.",
  },
];

const faqs = [
  {
    q: "What is Campaignly.AI?",
    a: "Campaignly.AI is an AI-powered marketing platform that helps businesses create advertising content, organise customer enquiries and manage WhatsApp follow-ups through one workspace.",
  },
  {
    q: "Who is Campaignly designed for?",
    a: "Campaignly is designed for small and medium-sized businesses, local service providers and business owners who want to simplify advertising and customer communication.",
  },
  {
    q: "Do I need marketing experience to use Campaignly?",
    a: "No. Campaignly guides you through your business profile, advertising copy and customer enquiries. You can review and adjust generated content before using it.",
  },
  {
    q: "How does AI advertisement generation work?",
    a: "Campaignly uses your business information, services, audience and objectives to generate relevant headlines, descriptions and calls to action. You can compare versions and edit them to match your message.",
  },
  {
    q: "Can I create Facebook and Instagram advertisements?",
    a: "Yes. Campaignly helps you prepare advertising content and campaign settings for Facebook and Instagram.",
  },
  {
    q: "How does the WhatsApp AI assistant work?",
    a: "The assistant uses your configured business information to help answer common questions, recognise interest and support follow-up conversations through a connected WhatsApp account.",
  },
  {
    q: "Can I take over a customer conversation?",
    a: "Yes. You can take control whenever a customer needs personal assistance and continue the discussion yourself.",
  },
  {
    q: "What is lead scoring?",
    a: "Lead scoring helps you understand customer interest using conversation context and engagement signals, so you can decide which enquiries may benefit from a personal response.",
  },
  {
    q: "Is advertising spend included in my subscription?",
    a: "No. Your Campaignly subscription covers access to the platform. Advertising budgets are separate and managed through your advertising provider.",
  },
  {
    q: "How does the free trial work?",
    a: "The free trial gives you 14 days to explore Campaignly. Review the subscription and payment details shown during checkout before activating a paid plan.",
  },
  {
    q: "Can I manage or cancel my subscription?",
    a: "Yes. Use the billing section in your dashboard and the Stripe customer portal for payment and cancellation options.",
  },
  {
    q: "Can Campaignly guarantee advertising results?",
    a: "Advertising performance depends on your offer, audience, budget, creative and market conditions. Campaignly helps you prepare content and manage follow-ups; individual results will vary.",
  },
];

const sampleLeads = [
  { name: "Olivia M.", enquiry: "Fitness trial", interest: "High", next: "Contact customer" },
  { name: "Jack R.", enquiry: "Membership pricing", interest: "Medium", next: "Follow up" },
  { name: "Amelia S.", enquiry: "Class timings", interest: "Medium", next: "Answer enquiry" },
  { name: "Noah T.", enquiry: "Personal training", interest: "High", next: "Personal response" },
];

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">{children}</p>
  );
}

const h2Class =
  "mt-3 max-w-2xl font-display text-3xl font-semibold text-teal-950 sm:text-4xl";

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-hero-mesh">
      <MarketingNav />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-12 pt-10 sm:gap-10 sm:px-6 sm:pb-16 sm:pt-14 lg:grid-cols-2 lg:items-center lg:gap-12 lg:pb-20 lg:pt-20">
          <div className="min-w-0">
            <span className="hero-fade hero-fade-badge inline-flex max-w-full rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold leading-snug text-teal-800 ring-1 ring-teal-100 sm:text-xs">
              AI-powered marketing for local businesses
            </span>
            <h1 className="mt-4 max-w-[38rem] font-display text-[clamp(1.75rem,9vw,2.5rem)] font-semibold leading-[1.12] tracking-tight text-teal-950 sm:mt-5 sm:text-5xl lg:max-w-2xl lg:text-[clamp(2.75rem,4.45vw,3.25rem)] lg:leading-[1.08]">
              <span className="hero-line hero-line-1 block">Create better ads.</span>
              <span className="hero-line hero-line-2 block">Follow up faster.</span>
              <span className="hero-line hero-line-3 block text-teal-700">Win more customers.</span>
            </h1>
            <div className="hero-fade hero-fade-copy mt-6 max-w-lg space-y-3">
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base lg:text-lg">
                Campaignly.AI helps you create Facebook and Instagram ads, organise incoming leads and
                automate WhatsApp follow-ups from one intelligent workspace.
              </p>
              <p className="text-sm leading-relaxed text-slate-500">
                Spend less time switching between tools and more time talking to potential customers.
              </p>
            </div>
            <div className="hero-fade hero-fade-cta mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap">
              <Link href="/register" className="btn-primary w-full justify-center rounded-full px-6 sm:w-auto">
                Start your free trial <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/#workflow"
                className="btn-secondary w-full justify-center rounded-full px-6 sm:w-auto"
              >
                Watch the 54-second demo
              </Link>
            </div>
            <p className="hero-fade hero-fade-cta mt-4 text-xs text-slate-500">
              14-day free trial · Plans from A$49/month
            </p>
          </div>

          <div className="hero-fade hero-fade-preview relative min-w-0">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl shadow-2xl shadow-teal-900/20 sm:rounded-2xl">
              <Image
                src="/brand/hero-campaign.jpg"
                alt="Campaignly product dashboard preview"
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 560px"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-teal-950/90 via-teal-950/40 to-transparent p-4 pt-12 text-white sm:p-6 sm:pt-16 md:p-8">
                <div className="text-xs font-medium text-teal-100 sm:text-sm">Sample product preview</div>
                <div className="mt-1 font-display text-lg font-semibold sm:mt-2 sm:text-xl md:text-2xl">
                  Ads · Leads · WhatsApp · Insights
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>How it works</SectionLabel>
          <h2 className={h2Class}>
            How Campaignly turns ad enquiries into conversations.
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600">
            Set up your business once. Campaignly uses those details to draft ads and help you
            answer enquiries, so you can step in when a customer is ready to book.
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {howSteps.map((s) => (
              <div
                key={s.step}
                className="card p-5 transition duration-200 ease-out hover:-translate-y-1 hover:border-[#0F766E] hover:bg-teal-50/40 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <div className="text-xs font-bold tracking-wide text-teal-700">Step {s.step}</div>
                <h3 className="mt-2 font-semibold text-teal-950">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-10">
            <Link href="/#workflow" className="btn-primary w-full justify-center rounded-full sm:w-auto">
              Watch the demo <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section id="workflow" aria-labelledby="workflow-title" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-14 sm:py-20">
        <div className="mx-auto max-w-[1288px] px-4 sm:px-6">
          <div className="mb-8 text-center">
            <SectionLabel>See it in action</SectionLabel>
            <h2 id="workflow-title" className={`${h2Class} mx-auto`}>From your first ad to a confirmed booking.</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-600">
              Watch a fitness studio create an ad, follow up on WhatsApp and step in when a lead is ready to book.
            </p>
          </div>
          <WorkflowShowcase />
        </div>
      </section>

      {/* Capabilities */}
      <section id="platform" className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-8 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-center text-sm font-semibold text-teal-900">
            Explore the tools behind each step
          </p>
          <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
            {capabilities.map((c, i) => (
              <div
                key={c.label}
                className="tool-icon-enter flex flex-col items-center gap-3 text-center"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <div className="glass-icon flex h-12 w-12 items-center justify-center rounded-2xl border border-white/60 bg-white/40 shadow-sm shadow-teal-900/5 backdrop-blur-md transition duration-200 ease-out hover:-translate-y-1 hover:border-[#0F766E]/35 hover:bg-white/55 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                  <c.icon className="h-5 w-5 text-[#0F766E]" strokeWidth={2} />
                </div>
                <span className="text-xs font-semibold text-teal-950 sm:text-sm">{c.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI ads */}
      <section id="ai-ads" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionLabel>AI Ad Generator</SectionLabel>
            <h2 className={h2Class}>Turn your business offer into advertising ideas in minutes.</h2>
            <p className="mt-3 text-slate-600">
              Describe what you&apos;re promoting and let Campaignly create advertising copy tailored
              to your audience, industry and brand voice. Compare headlines and refine your message
              before sharing it with potential customers.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "Generate Facebook and Instagram ad copy",
                "Create multiple headline and description variations",
                "Personalise content using your business profile",
                "Explore research-informed advertising ideas",
                "Review potential advertising quality issues",
                "Save and revisit your favourite creatives",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/register"
              className="btn-primary mt-8 w-full justify-center rounded-full sm:w-auto"
            >
              Create your first ad <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="card min-w-0 space-y-4 p-4 shadow-lg shadow-teal-900/5 sm:p-6">
            <div className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              Illustrative example
            </div>
            <div className="space-y-2 text-sm">
              <div>
                <span className="font-medium text-slate-500">Business</span>
                <p className="font-semibold text-teal-950">Momentum Fitness Studio</p>
              </div>
              <div>
                <span className="font-medium text-slate-500">Offer</span>
                <p className="text-teal-950">Seven-day introductory fitness pass</p>
              </div>
              <div>
                <span className="font-medium text-slate-500">Audience</span>
                <p className="text-teal-950">
                  Local adults interested in beginner-friendly fitness classes
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-teal-50 p-4 ring-1 ring-teal-100">
              <p className="font-display text-lg font-semibold text-teal-950">
                Your First Week of Fitness Starts Here
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Discover beginner-friendly classes, supportive coaches and a welcoming fitness
                community. Explore Momentum Fitness Studio with our seven-day introductory pass.
              </p>
              <span className="mt-4 inline-flex rounded-full bg-teal-700 px-3 py-1 text-xs font-semibold text-white">
                Learn More
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Leads */}
      <section id="leads" className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <SectionLabel>Lead Management</SectionLabel>
            <h2 className={h2Class}>Know who needs your attention next.</h2>
            <p className="mt-3 text-slate-600">
              Keep enquiries organised in a centralised lead inbox. Review conversation history,
              track interest and identify opportunities ready for a personal response.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Centralised lead inbox",
                body: "View customer details, previous interactions and enquiry status together.",
              },
              {
                title: "Intelligent lead scoring",
                body: "Use engagement signals and conversation context to understand interest.",
              },
              {
                title: "Conversation history",
                body: "Review previous messages before responding so customers are not repeating themselves.",
              },
              {
                title: "Follow-up management",
                body: "Track upcoming follow-ups and spot conversations that need attention.",
              },
            ].map((c) => (
              <div
                key={c.title}
                className="card p-5 transition duration-200 ease-out hover:-translate-y-1 hover:border-[#0F766E] hover:bg-teal-50/40 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <h3 className="font-semibold text-teal-950">
                  {c.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600">{c.body}</p>
              </div>
            ))}
          </div>

          <div className="card mt-10 overflow-x-hidden overflow-y-visible">
            <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sample demonstration data
            </div>
            {/* Mobile cards */}
            <div className="divide-y divide-[var(--line)] sm:hidden">
              {sampleLeads.map((row) => (
                <div
                  key={row.name}
                  className="origin-center space-y-1.5 px-4 py-4 text-sm transition duration-200 ease-out hover:z-10 hover:scale-[1.03] hover:bg-teal-50/70 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:scale-100"
                >
                  <div className="font-semibold text-teal-950">{row.name}</div>
                  <div className="text-slate-600">{row.enquiry}</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    <span>
                      <span className="text-slate-500">Interest:</span>{" "}
                      <span className="font-medium text-teal-800">{row.interest}</span>
                    </span>
                    <span>
                      <span className="text-slate-500">Next:</span>{" "}
                      <span className="font-medium text-slate-700">{row.next}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop grid table (div rows so hover scale works) */}
            <div className="hidden min-w-[36rem] sm:block">
              <div className="grid grid-cols-4 border-b border-[var(--line)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Customer</span>
                <span>Enquiry</span>
                <span>Interest</span>
                <span>Next action</span>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {sampleLeads.map((row) => (
                  <div
                    key={row.name}
                    className="grid origin-center grid-cols-4 px-4 py-3 text-sm transition duration-200 ease-out hover:z-10 hover:scale-[1.03] hover:bg-teal-50/70 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:scale-100"
                  >
                    <span className="font-medium text-teal-950">{row.name}</span>
                    <span className="text-slate-600">{row.enquiry}</span>
                    <span className="text-teal-800">{row.interest}</span>
                    <span className="text-slate-600">{row.next}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Link
            href="/register"
            className="btn-primary mt-10 w-full justify-center rounded-full sm:w-auto"
          >
            Start your free trial <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* WhatsApp */}
      <section
        id="whatsapp"
        aria-labelledby="whatsapp-heading"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[radial-gradient(ellipse_at_20%_55%,#dbf4ee,transparent_50%),linear-gradient(white,var(--surface))] py-16 sm:py-20"
      >
        <div className="mx-auto grid max-w-xl gap-7 px-4 sm:px-6 lg:max-w-6xl lg:grid-cols-2 lg:gap-x-16 lg:gap-y-6">
          <div className="self-end lg:col-start-2">
            <SectionLabel>WhatsApp AI Assistant</SectionLabel>
            <h2 id="whatsapp-heading" className={h2Class}>
              Turn conversations into <span className="text-[var(--brand)]">customers.</span>
            </h2>
            <p className="mt-3 leading-relaxed text-[var(--muted)]">
              Answer enquiries, follow up automatically and spot customers who are ready to buy.
              Try replying as Olivia, then take over as the studio owner.
            </p>
          </div>
          <WhatsAppDemo />
          <div className="lg:col-start-2">
            <ul className="space-y-4">
              {([
                [Sparkles, "Instant AI replies", "Answer questions using your business details."],
                [Clock3, "Intelligent follow-ups", "Continue the conversation at the right time."],
                [Gauge, "Customer intent scoring", "See which enquiries signal buying interest."],
                [Headphones, "Human takeover", "Step in when a customer needs you."],
              ] as const).map(([Icon, title, detail]) => (
                <li key={title} className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-100/60 text-[var(--brand)]">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <strong className="text-[15px] text-[var(--ink)]">{title}</strong>
                    <p className="text-sm text-[var(--muted)]">{detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link href="/register" className="btn-primary mt-7 w-full justify-center rounded-full sm:w-auto">
              Start your free trial <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Industries */}
      <section
        id="industries"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>Built for your industry</SectionLabel>
          <h2 className={h2Class}>Marketing that understands your business.</h2>
          <p className="mt-3 max-w-2xl text-slate-600">
            Every business attracts and follows up with customers differently. Campaignly adapts
            your advertising content and conversations to your industry, services and goals.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {industries.map((ind) => (
              <div
                key={ind.title}
                className="card p-5 transition duration-200 ease-out hover:-translate-y-1 hover:border-[#0F766E] hover:bg-teal-50/40 hover:shadow-md hover:shadow-teal-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <h3 className="font-semibold text-teal-950">
                  {ind.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600">{ind.body}</p>
              </div>
            ))}
          </div>
          <Link
            href="/diagnostic"
            className="btn-secondary mt-10 w-full justify-center rounded-full sm:w-auto"
          >
            Take the free marketing assessment <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 border-t border-teal-900/10 bg-[radial-gradient(ellipse_at_50%_52%,#dff6ef,transparent_68%),linear-gradient(white,var(--surface))] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <PricingCards>
            <div className="mx-auto max-w-2xl text-center">
              <SectionLabel>Simple pricing</SectionLabel>
              <h2 className={`${h2Class} mx-auto text-center`}>
                Choose a plan that grows with your business.
              </h2>
              <p className="mt-3 text-slate-600">
                Start with a 14-day free trial and explore how Campaignly can support your advertising
                and customer follow-ups.
              </p>
            </div>
          </PricingCards>
          <p className="mt-8 text-center text-sm text-slate-500">
            All prices are in Australian dollars and include GST. Advertising spend is separate from
            your Campaignly subscription.{" "}
            <Link href="/pricing" className="font-medium text-teal-800 underline-offset-2 hover:underline">
              Compare all plan features
            </Link>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section
        id="faq"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <SectionLabel>Frequently asked questions</SectionLabel>
            <h2 className={`${h2Class} mx-auto`}>Questions? We&apos;ve got answers.</h2>
          </div>
          <div className="mt-10 space-y-3">
            {faqs.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-[var(--line)] bg-white open:shadow-sm"
              >
                <summary className="cursor-pointer list-none px-4 py-4 text-sm font-semibold text-teal-950 marker:content-none sm:px-5 sm:text-base [&::-webkit-details-marker]:hidden">
                  <span className="flex items-start justify-between gap-3 text-left">
                    <span className="min-w-0 flex-1">{item.q}</span>
                    <span className="shrink-0 text-teal-600 transition group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="border-t border-[var(--line)] px-4 py-4 text-sm leading-relaxed text-slate-600 sm:px-5">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Assessment */}
      <section
        id="resources"
        aria-labelledby="readiness-title"
        className="scroll-mt-20 overflow-hidden border-t border-teal-900/10 bg-[radial-gradient(ellipse_at_76%_50%,#d4f3eb,transparent_53%),linear-gradient(white,var(--surface))] py-16 sm:py-20"
      >
        <div className="mx-auto grid max-w-xl gap-8 px-4 sm:px-6 lg:max-w-6xl lg:grid-cols-2 lg:gap-x-16 lg:gap-y-7">
          <div className="self-end">
            <SectionLabel>Free marketing assessment</SectionLabel>
            <h2 id="readiness-title" className={h2Class}>
              Discover what’s holding <span className="text-[var(--brand)]">your marketing back.</span>
            </h2>
            <p className="mt-3 leading-relaxed text-[var(--muted)]">
              Find out how ready your business is to turn Facebook and Instagram ads into
              customer enquiries. Get a personalised score and practical recommendations
              for your next campaign.
            </p>
          </div>
          <MarketingReadinessPreview />
          <div>
            <ul className="space-y-4">
              {([
                [Target, "Personalised readiness score", "See where your marketing stands out of 100."],
                [ScanSearch, "Identify opportunities", "Discover gaps in your advertising and lead management."],
                [ClipboardList, "Actionable recommendations", "Know what to improve before your next campaign."],
              ] as const).map(([Icon, title, detail]) => (
                <li key={title} className="group flex items-center gap-3">
                  <span className="glass-icon grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/60 bg-white/40 text-[#0F766E] shadow-sm shadow-teal-900/5 backdrop-blur-md motion-safe:transition duration-200 ease-out motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:border-[#0F766E]/35 motion-safe:group-hover:bg-white/55 motion-safe:group-hover:shadow-md motion-reduce:transition-none">
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <strong className="text-[15px] text-[var(--ink)]">{title}</strong>
                    <p className="text-sm text-[var(--muted)]">{detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link
              href="/diagnostic"
              className="btn-primary group mt-8 w-full justify-center rounded-full sm:w-auto"
            >
              Get my free assessment
              <ArrowRight aria-hidden="true" className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1" />
            </Link>
            <p className="mt-3 text-xs text-[var(--muted)]">Free assessment · No subscription required</p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="border-t border-teal-900/10 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-2xl bg-teal-950 px-5 py-10 text-center text-white shadow-xl shadow-teal-900/20 sm:rounded-3xl sm:px-12 sm:py-14">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl md:text-4xl">
              Ready to make marketing easier for your business?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm text-teal-100/85 sm:text-base">
              Create advertising content, organise your leads and keep customer conversations moving
              with Campaignly.AI.
            </p>
            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/register"
                className="btn w-full justify-center rounded-full bg-[var(--accent)] px-6 text-white hover:bg-orange-500 sm:w-auto"
              >
                Start your 14-day free trial <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/diagnostic"
                className="btn w-full justify-center rounded-full border border-teal-600 bg-transparent px-6 text-teal-50 hover:bg-teal-900 sm:w-auto"
              >
                Check my marketing readiness
              </Link>
            </div>
            <p className="mt-5 text-xs text-teal-200/75 sm:text-sm">
              Set up your business profile and start creating your first advertisement today.
            </p>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
