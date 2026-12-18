import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-hero-mesh">
      <MarketingNav />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-teal-950">Terms of Service</h1>
        <p className="mt-3 text-sm text-slate-500">Last updated: December 18, 2026</p>
        <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Using Campaignly.AI</h2>
            <p className="mt-2">These Terms govern your access to and use of Campaignly.AI, including its website, advertising tools, lead management, and messaging features (the &quot;Service&quot;). By creating an account or using the Service, you agree to these Terms. If you use the Service for a business, you confirm that you can bind that business to these Terms. You must be legally able to enter into this agreement.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Your account and workspace</h2>
            <p className="mt-2">You are responsible for keeping your sign-in credentials secure, providing accurate account information, and all activity in your account. Keep access limited to people who are authorized to act for your business. Tell us promptly if you suspect unauthorized access. You are responsible for information and content that you and your team add to a workspace, including lead records and messages.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Meta and WhatsApp integrations</h2>
            <p className="mt-2">You may connect Meta or WhatsApp Business accounts through Meta&apos;s authorization and Embedded Signup flows. You authorize Campaignly.AI to access and use the information and permissions you select to provide the connected features. You must own or be authorized to administer each connected account, have the right to share related data, and comply with Meta&apos;s and WhatsApp&apos;s applicable terms, policies, messaging rules, and laws. You can disconnect an integration through the available product controls or Meta settings. Disconnecting may stop future integration activity; it does not necessarily delete information already in your workspace. See our <a className="text-teal-800 underline" href="/data-deletion">data deletion page</a> for deletion requests.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Acceptable use</h2>
            <p className="mt-2">You may not use the Service to break the law, violate another person&apos;s rights, send unlawful or unsolicited communications, misrepresent your identity or business, distribute malware, probe or disrupt systems, bypass access controls, or interfere with the Service. You must honor consent, opt-out, and other recipient rights for advertising and messaging. We may investigate suspected misuse and restrict or suspend access when reasonably needed to protect the Service, users, or others.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Your content and our service</h2>
            <p className="mt-2">You retain your rights to content you submit. You give us permission to host, process, and display that content as needed to operate and improve the Service and provide features you request. You are responsible for ensuring you have the rights and legal basis to submit it. Campaignly.AI and its software, design, and branding remain owned by us or our licensors. These Terms do not transfer ownership of either party&apos;s intellectual property.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Third-party services and availability</h2>
            <p className="mt-2">The Service may rely on third-party services, including Google, Meta, and WhatsApp. Those services are governed by their own terms and privacy policies, and their availability, features, and decisions are outside our control. We may change, suspend, or discontinue parts of Campaignly.AI as it develops. We aim to keep the Service useful and available, but do not promise uninterrupted or error-free operation.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">No guarantee of Meta approval</h2>
            <p className="mt-2">Campaignly.AI can help prepare advertising and connect business tools, but Meta independently reviews, approves, rejects, limits, or removes apps, accounts, ads, templates, and messaging activity. We do not guarantee Meta or WhatsApp approval, account access, campaign performance, delivery, leads, sales, or business results.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Disclaimer and liability</h2>
            <p className="mt-2">To the extent permitted by law, the Service is provided &quot;as is&quot; and &quot;as available,&quot; without warranties of any kind, whether express or implied. To the extent permitted by law, Campaignly.AI will not be liable for indirect, incidental, special, consequential, or punitive damages, or loss of profits, data, goodwill, or business opportunities arising from your use of the Service. Nothing in these Terms limits liability that cannot legally be limited.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Suspension, termination, and changes</h2>
            <p className="mt-2">You may stop using the Service at any time and request account or data deletion by contacting us. We may suspend or end access if you materially breach these Terms, create risk or legal exposure, or if we discontinue the Service. We may update these Terms by posting a revised version here and changing the date. Continued use after the revised Terms take effect means you accept them.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Contact</h2>
            <p className="mt-2">Questions about these Terms can be sent to <a className="text-teal-800 underline" href="mailto:itshabib86@gmail.com">itshabib86@gmail.com</a> or through <a className="text-teal-800 underline" href="https://campaignlyai.ihabib.tech/contact">our contact page</a>.</p>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
