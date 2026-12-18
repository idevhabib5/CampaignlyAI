import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";

export default function DataDeletionPage() {
  return (
    <div className="min-h-screen bg-hero-mesh">
      <MarketingNav />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-teal-950">Data Deletion Instructions</h1>
        <p className="mt-3 text-sm text-slate-500">For Campaignly.AI accounts and Facebook or WhatsApp connections</p>
        <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Request deletion</h2>
            <p className="mt-2">To request deletion of data associated with your Campaignly.AI account or Facebook/WhatsApp-linked connection, email <a className="text-teal-800 underline" href="mailto:itshabib86@gmail.com?subject=Campaignly.AI%20data%20deletion%20request">itshabib86@gmail.com</a> with the subject “Campaignly.AI data deletion request.” Include the email address on your Campaignly.AI account, the business or workspace name, and—if relevant—the Facebook or WhatsApp Business account or phone number you connected. Do not include passwords, access tokens, or other secrets.</p>
            <p className="mt-2">We may contact you to verify that you own or are authorized to request deletion for the account. We aim to acknowledge requests within 10 business days and complete verified deletion requests within 30 days, subject to lawful retention requirements and technical backup cycles.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">What we delete</h2>
            <p className="mt-2">After verifying and processing your request, we delete or de-identify the associated Campaignly.AI account and workspace data, including connected Facebook/WhatsApp identifiers and connection tokens, conversations and message history stored for that workspace, and leads and related notes tied to that workspace. We also remove associated profile and business data where applicable. Information retained in protected backups is removed through the normal backup rotation, and information we must keep by law is restricted and retained only for that purpose.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Disconnect Facebook or WhatsApp</h2>
            <p className="mt-2">You can also remove Campaignly.AI from your Facebook account&apos;s Business Integrations settings and disconnect WhatsApp in the product if that option is available. This revokes or stops future access through the integration, but it does not by itself delete information already stored in Campaignly.AI. Send the request above for deletion of stored workspace data. Removing Campaignly.AI from Meta does not delete your Facebook or WhatsApp account.</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-teal-950">Need help?</h2>
            <p className="mt-2">Contact <a className="text-teal-800 underline" href="mailto:itshabib86@gmail.com">itshabib86@gmail.com</a> or visit <a className="text-teal-800 underline" href="https://campaignlyai.ihabib.tech/contact">campaignlyai.ihabib.tech/contact</a>. See our <a className="text-teal-800 underline" href="/privacy">Privacy Policy</a> for more about how we handle information.</p>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
