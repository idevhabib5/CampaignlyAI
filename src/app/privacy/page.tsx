import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";

const updatedAt = "December 18, 2026";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-hero-mesh">
      <MarketingNav />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-teal-950">Privacy Policy</h1>
        <p className="mt-3 text-sm text-slate-500">Last updated: {updatedAt}</p>
        <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-teal-950">About this policy</h2>
            <p className="mt-2">This Privacy Policy explains how Campaignly.AI (&quot;Campaignly,&quot; &quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) collects, uses, stores, and shares information when you use our website and marketing, advertising, lead-management, and WhatsApp tools at <a className="text-teal-800 underline" href="https://campaignlyai.ihabib.tech">campaignlyai.ihabib.tech</a> (the &quot;Service&quot;). By using the Service, you acknowledge this policy. If you do not agree, do not use the Service.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Information we collect</h2>
            <p className="mt-2">We collect information you provide, information created through your use of the Service, and limited technical information needed to operate and protect it. This may include your name, email address, business and workspace details, preferences, support requests, and account credentials or authentication identifiers. If you use lead-management features, we process lead details you or your team submit, such as names, contact information, notes, source, and status. You are responsible for having an appropriate basis to provide another person&apos;s information to the Service.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Google sign-in</h2>
            <p className="mt-2">If you choose Google sign-in, Google shares basic account information such as your name, email address, and account identifier to authenticate you and create or access your Campaignly account. We use Google sign-in data for authentication and account administration. We do not use it for advertising, sell it, or transfer it to third parties except as needed to provide the Service, protect users, or comply with law. Google&apos;s own handling of your information is governed by Google&apos;s privacy policy.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Meta and WhatsApp connections</h2>
            <p className="mt-2">If you connect a Meta account or a WhatsApp Business account using Meta Embedded Signup, we receive and process the account, business, phone-number, and setup information Meta makes available to complete and operate that connection. Depending on the permissions and features you choose, this can include business and WhatsApp Business Account identifiers, phone-number identifiers and display details, connection status, and access tokens or related credentials. Tokens are used to authenticate authorized requests to Meta and WhatsApp on your behalf, are protected with access controls, and are not displayed publicly. We do not ask for your personal WhatsApp password.</p>
            <p className="mt-2">When you use WhatsApp features, we process messages and related delivery or conversation information made available through the connected account, together with lead or customer details needed to provide inbox, follow-up, and lead-management features. Message content is used to deliver the features you request, maintain conversation history for your workspace, provide support, and protect the Service. You must have the necessary rights and permissions to connect accounts and communicate with recipients, and must follow Meta&apos;s and WhatsApp&apos;s terms and policies.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">How we use information</h2>
            <p className="mt-2">We use information to provide and maintain accounts and workspaces; connect and operate advertising, lead, and WhatsApp features; personalize and improve the Service; respond to requests; send important service notices; diagnose errors; prevent fraud, abuse, and security incidents; and meet legal obligations. We do not sell personal information.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Cookies and similar technologies</h2>
            <p className="mt-2">The website may use essential cookies or similar storage for sign-in, session security, and remembering necessary settings. Your browser can block or delete cookies, but some parts of the Service may then not work. If we add analytics or other optional cookies, we will describe them here and provide any consent choices required by law.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Service providers and disclosures</h2>
            <p className="mt-2">We may share information with service providers that host, secure, support, or operate the Service, and with Google, Meta, and WhatsApp when you choose features that require those integrations. Providers may process information only to perform services for us and subject to appropriate protections. We may disclose information to comply with law, enforce our terms, protect rights and safety, or in connection with a business transfer. We do not sell or rent your information to data brokers or advertisers.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Retention and security</h2>
            <p className="mt-2">We keep account, connection, message, and lead information while needed to provide the Service, maintain your workspace, resolve disputes, enforce agreements, and meet legal obligations. Retention periods depend on the type of information and your use of the Service. We use reasonable administrative and technical safeguards, including access controls, to protect information. No online service can guarantee absolute security.</p>
            <p className="mt-2">When information is no longer needed, we delete it or de-identify it where reasonably practicable. Disconnecting an integration stops future access through that connection but may not automatically erase information already stored in your workspace. See our <a className="text-teal-800 underline" href="/data-deletion">data deletion instructions</a> to request deletion.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Your choices and rights</h2>
            <p className="mt-2">You can update account details in the Service, disconnect integrations where available, and request access to or deletion of your information by contacting us. Depending on where you live, you may have additional privacy rights. We may need to verify your identity and may retain information where the law requires or permits it.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Children and changes</h2>
            <p className="mt-2">The Service is intended for business users and is not directed to children. We may update this policy as the Service changes. We will post the revised version here and update the date above; continued use after an update means you acknowledge the revised policy.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Contact</h2>
            <p className="mt-2">For privacy questions or requests, email <a className="text-teal-800 underline" href="mailto:itshabib86@gmail.com">itshabib86@gmail.com</a> or write to Campaignly.AI through <a className="text-teal-800 underline" href="https://campaignlyai.ihabib.tech/contact">our contact page</a>.</p>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
