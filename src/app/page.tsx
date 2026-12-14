import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  Megaphone,
  MessageCircle,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";
import { PLANS } from "@/lib/utils";

const pricingPlans = PLANS.filter((p) => ["STARTER", "GROWTH", "PRO"].includes(p.id));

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
    title: "Tell us about your business",
    body: "Add your services, audience, offers and brand preferences so Campaignly can personalise your ads and replies.",
  },
  {
    step: "02",
    title: "Create your advertisements",
    body: "Generate headlines, primary text and calls to action. Compare variations and review quality suggestions before you publish.",
  },
  {
    step: "03",
    title: "Organise your leads",
    body: "Keep customer details, enquiry history and follow-up activity in one lead workspace so nothing slips.",
  },
  {
    step: "04",
    title: "Follow up on WhatsApp",
    body: "Let your AI assistant answer common questions, recognise interest and support follow-ups — take over whenever a customer needs you.",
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

const walkthrough = [
  {
    title: "Create the offer",
    body: "A local fitness studio wants to promote its seven-day introductory membership.",
  },
  {
    title: "Generate the advertisement",
    body: "Campaignly creates multiple advertising variations using the studio’s services, audience and brand tone.",
  },
  {
    title: "Organise customer enquiries",
    body: "The studio reviews interested customers and enquiry history in the lead inbox.",
  },
  {
    title: "Continue the conversation",
    body: "The WhatsApp assistant answers common questions and identifies people ready to join.",
  },
  {
    title: "Take over personally",
    body: "The owner continues promising conversations and helps customers arrange their first visit.",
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

const waMessages = [
  {
    from: "customer" as const,
    text: "Hi, I saw your fitness introduction offer. Is it suitable for beginners?",
  },
  {
    from: "ai" as const,
    text: "Hi! Yes, our introductory classes are designed for beginners. Would you prefer morning or evening sessions?",
  },
  {
    from: "customer" as const,
    text: "Evenings would be better. How do I get started?",
  },
  {
    from: "ai" as const,
    text: "I can help you with that. Would you like our team to contact you about available evening sessions?",
  },
  {
    from: "customer" as const,
    text: "Yes, please. I'm interested in starting this week.",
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

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-hero-mesh">
      <MarketingNav />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-12 pt-10 sm:gap-10 sm:px-6 sm:pb-16 sm:pt-14 lg:grid-cols-2 lg:items-center lg:gap-12 lg:pb-20 lg:pt-20">
          <div className="min-w-0">
            <span className="inline-flex max-w-full rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold leading-snug text-teal-800 ring-1 ring-teal-100 sm:text-xs">
              AI-powered marketing for local businesses
            </span>
            <h1 className="mt-4 max-w-xl text-balance font-display text-[1.75rem] font-semibold leading-tight text-teal-950 sm:mt-5 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">
              Create better ads. Follow up faster. Win more customers.
            </h1>
            <p className="mt-4 max-w-lg text-sm text-slate-600 sm:text-base lg:text-lg">
              Campaignly.AI helps you create Facebook and Instagram ads, organise incoming leads and
              automate WhatsApp follow-ups from one intelligent workspace.
            </p>
            <p className="mt-3 max-w-lg text-sm text-slate-500">
              Spend less time switching between tools and more time talking to potential customers.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap">
              <Link href="/register" className="btn-primary w-full justify-center rounded-full px-6 sm:w-auto">
                Start your free trial <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/#how-it-works"
                className="btn-secondary w-full justify-center rounded-full px-6 sm:w-auto"
              >
                See how it works
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">14-day free trial · Plans from A$49/month</p>
          </div>

          <div className="relative min-w-0">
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

      {/* Capabilities */}
      <section id="platform" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-12 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-center text-sm font-semibold text-teal-900">
            Everything connected in one workspace
          </p>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {capabilities.map((c) => (
              <div
                key={c.label}
                className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-5 text-center"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
                  <c.icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold text-teal-950 sm:text-sm">{c.label}</span>
              </div>
            ))}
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
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
            From your business profile to your next customer conversation.
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600">
            Creating ads, tracking enquiries and responding to customers can feel like a full-time
            job. Campaignly connects the workflow so you can manage interest from the first
            advertisement to the next conversation.
          </p>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {howSteps.map((s) => (
              <div key={s.step} className="card p-6">
                <div className="text-xs font-bold tracking-wide text-teal-700">Step {s.step}</div>
                <h3 className="mt-2 font-semibold text-teal-950">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-10">
            <Link href="/#ai-ads" className="btn-primary w-full justify-center rounded-full sm:w-auto">
              Explore the platform <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* AI ads */}
      <section id="ai-ads" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionLabel>AI Ad Generator</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              Turn your business offer into advertising ideas in minutes.
            </h2>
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

      {/* WhatsApp */}
      <section
        id="whatsapp"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div className="card overflow-hidden p-0 shadow-lg shadow-teal-900/5 lg:order-1">
            <div className="bg-[#075e54] px-4 py-3 text-sm font-semibold text-white">
              Illustrative WhatsApp conversation
            </div>
            <div className="space-y-2 bg-[#ece5dd] p-4">
              {waMessages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.from === "customer" ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm shadow-sm ${
                      m.from === "customer"
                        ? "rounded-bl-md bg-white text-teal-950"
                        : "rounded-br-md bg-[#dcf8c6] text-teal-950"
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-3 border-t border-[var(--line)] bg-white px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-teal-900">Customer interest:</span> High
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-semibold text-teal-900">Recommended:</span> Personal follow-up
              </div>
              <span className="inline-flex w-fit rounded-full bg-teal-700 px-3 py-1 text-xs font-semibold text-white">
                Take over conversation
              </span>
            </div>
          </div>

          <div className="lg:order-2">
            <SectionLabel>WhatsApp AI Assistant</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              Keep customer conversations moving, even when you&apos;re busy.
            </h2>
            <p className="mt-3 text-slate-600">
              Your AI assistant helps answer common questions using your business information,
              recognise customer interest and support timely follow-ups through WhatsApp. When a
              conversation needs personal attention, you can step in yourself.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "AI-assisted customer replies",
                "Business-specific responses",
                "Customer intent recognition",
                "Follow-up scheduling",
                "Lead interest scoring",
                "Human takeover controls",
                "Customer opt-out handling",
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
              Explore WhatsApp automation <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Leads */}
      <section id="leads" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <SectionLabel>Lead Management</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              Know who needs your attention next.
            </h2>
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
              <div key={c.title} className="card p-5">
                <h3 className="font-semibold text-teal-950">{c.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{c.body}</p>
              </div>
            ))}
          </div>

          <div className="card mt-10 overflow-hidden">
            <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sample demonstration data
            </div>
            {/* Mobile cards */}
            <div className="divide-y divide-[var(--line)] sm:hidden">
              {sampleLeads.map((row) => (
                <div key={row.name} className="space-y-1.5 px-4 py-4 text-sm">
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
            {/* Desktop table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b border-[var(--line)] text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Enquiry</th>
                    <th className="px-4 py-3 font-semibold">Interest</th>
                    <th className="px-4 py-3 font-semibold">Next action</th>
                  </tr>
                </thead>
                <tbody>
                  {sampleLeads.map((row) => (
                    <tr key={row.name} className="border-b border-[var(--line)] last:border-0">
                      <td className="px-4 py-3 font-medium text-teal-950">{row.name}</td>
                      <td className="px-4 py-3 text-slate-600">{row.enquiry}</td>
                      <td className="px-4 py-3 text-teal-800">{row.interest}</td>
                      <td className="px-4 py-3 text-slate-600">{row.next}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Link
            href="/register"
            className="btn-primary mt-10 w-full justify-center rounded-full sm:w-auto"
          >
            Discover lead management <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Industries */}
      <section
        id="industries"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>Built for your industry</SectionLabel>
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
            Marketing that understands your business.
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600">
            Every business attracts and follows up with customers differently. Campaignly adapts
            your advertising content and conversations to your industry, services and goals.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {industries.map((ind) => (
              <div key={ind.title} className="card p-5">
                <h3 className="font-semibold text-teal-950">{ind.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{ind.body}</p>
              </div>
            ))}
          </div>
          <Link
            href="/diagnostic"
            className="btn-secondary mt-10 w-full justify-center rounded-full sm:w-auto"
          >
            See how Campaignly fits your business <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Walkthrough */}
      <section
        id="walkthrough"
        className="scroll-mt-20 border-t border-teal-900/10 bg-white py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>Product walkthrough</SectionLabel>
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
            See how a local business could use Campaignly.
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600">
            Follow a fitness studio as it creates an introductory offer, prepares an advertisement
            and manages enquiries from interested customers.
          </p>
          <ol className="mt-12 space-y-4">
            {walkthrough.map((w, i) => (
              <li key={w.title} className="card flex gap-4 p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-teal-950">{w.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{w.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <Link
            href="/register"
            className="btn-primary mt-10 w-full justify-center rounded-full sm:w-auto"
          >
            Start exploring Campaignly <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Assessment */}
      <section
        id="resources"
        className="scroll-mt-20 border-t border-teal-900/10 bg-[var(--surface)] py-16 sm:py-20"
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionLabel>Free marketing assessment</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              How ready is your business to turn advertising into enquiries?
            </h2>
            <p className="mt-3 text-slate-600">
              Answer a few quick questions about your advertising, creative process and lead
              management. Receive a marketing readiness score with practical recommendations.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "A personalised readiness score out of 100",
                "An assessment of your current marketing process",
                "Recommendations based on your answers",
                "Suggested areas for improvement",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/diagnostic"
              className="btn-primary mt-8 w-full justify-center rounded-full sm:w-auto"
            >
              Check my marketing readiness <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-3 text-xs text-slate-500">Free assessment · No subscription required</p>
          </div>
          <div className="card p-6 text-center shadow-lg shadow-teal-900/5 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Example scorecard
            </p>
            <p className="mt-4 text-sm font-medium text-teal-800">Marketing readiness</p>
            <p className="mt-2 font-display text-5xl font-semibold text-teal-950">72/100</p>
            <div className="mt-6 space-y-2 text-left text-sm text-slate-600">
              <p className="font-semibold text-teal-950">Your suggested priorities</p>
              {[
                "Review your ad creative process",
                "Centralise customer enquiries",
                "Improve follow-up consistency",
              ].map((p) => (
                <p key={p} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  {p}
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 border-t border-teal-900/10 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <SectionLabel>Simple pricing</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              Choose a plan that grows with your business.
            </h2>
            <p className="mt-3 text-slate-600">
              Start with a 14-day free trial and explore how Campaignly can support your advertising
              and customer follow-ups.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:mt-12 md:grid-cols-3">
            {pricingPlans.map((plan) => {
              const popular = "popular" in plan && Boolean(plan.popular);
              return (
                <div
                  key={plan.id}
                  className={`card relative flex flex-col p-5 sm:p-6 ${
                    popular ? "mt-2 ring-2 ring-teal-700 shadow-lg shadow-teal-900/10 md:mt-0" : ""
                  }`}
                >
                  {popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--accent)] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                      Recommended
                    </div>
                  )}
                  <div className="font-semibold text-teal-950">{plan.name}</div>
                  <div className="mt-3 font-display text-4xl font-semibold text-teal-950">
                    A${plan.price}
                    <span className="text-base font-sans font-normal text-slate-500">
                      /{plan.period}
                    </span>
                  </div>
                  {"annualPrice" in plan && plan.annualPrice > 0 && (
                    <div className="mt-1 text-xs text-slate-500">
                      or A${plan.annualPrice}/year (incl. GST)
                    </div>
                  )}
                  <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
                    {plan.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>
                          {f === "RAG-enhanced creatives"
                            ? "Research-informed creative suggestions"
                            : f === "WhatsApp nurturing"
                              ? "WhatsApp follow-ups"
                              : f === "Performance sync"
                                ? "Campaign performance insights"
                                : f}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Link href="/register" className="btn-primary mt-8 w-full rounded-full text-center">
                    Start free trial
                  </Link>
                </div>
              );
            })}
          </div>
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
            <h2 className="mt-3 font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              Questions? We&apos;ve got answers.
            </h2>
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
