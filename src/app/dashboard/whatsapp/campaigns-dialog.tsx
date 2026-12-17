"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Check, LoaderCircle, Megaphone, Send, Upload, X } from "lucide-react";

type Template = { name: string; language: string; body: string; parameterCount: number };
type Contact = { id: string; name: string; phone: string | null; eligible: boolean; reason: string | null };
type PreviewRow = { name: string; phone: string; email?: string; status: "ready" | "duplicate" };
type CampaignSummary = { id: string; name: string; status: string; sentCount: number; failedCount: number; recipientCount: number; createdAt: string };

type Props = {
  onClose: () => void;
  onSent: (message: string) => void;
  connected: boolean;
  displayNumber: string | null;
};

export function WhatsAppCampaignDialog({ onClose, onSent, connected, displayNumber }: Props) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [importBusy, setImportBusy] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [campaignName, setCampaignName] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateLanguage, setTemplateLanguage] = useState("");
  const [variables, setVariables] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const requestKey = useRef<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/whatsapp/campaigns", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load campaign setup.");
      setTemplates(data.templates || []);
      setContacts(data.contacts || []);
      const nextTemplate = data.templates?.find((item: Template) => item.name === templateName && item.language === templateLanguage) || data.templates?.[0];
      if (nextTemplate && !templateName) {
        setTemplateName(nextTemplate.name);
        setTemplateLanguage(nextTemplate.language);
        setVariables(Array.from({ length: Math.max(0, nextTemplate.parameterCount - 1) }, () => ""));
      }
      setCampaigns(data.campaigns || []);
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : "Could not load campaign setup."]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  const template = templates.find((item) => item.name === templateName && item.language === templateLanguage) || null;
  const eligibleContacts = useMemo(() => contacts.filter((contact) => contact.eligible), [contacts]);
  const filteredContacts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? contacts.filter((contact) => `${contact.name} ${contact.phone || ""}`.toLowerCase().includes(query)) : contacts;
  }, [contacts, search]);
  const readyRows = previewRows.filter((row) => row.status === "ready");
  const selectedSample = eligibleContacts.find((contact) => selectedIds.includes(contact.id));
  const previewMessage = template?.body
    ? template.body.replace(/\{\{1\}\}/g, selectedSample?.name || "Customer").replace(/\{\{(\d+)\}\}/g, (match, index: string) => Number(index) === 1 ? match : variables[Number(index) - 2] || match)
    : "Select an approved marketing template to preview it.";

  function setTemplate(name: string, language: string) {
    setTemplateName(name);
    setTemplateLanguage(language);
    const selected = templates.find((item) => item.name === name && item.language === language);
    setVariables(Array.from({ length: Math.max(0, (selected?.parameterCount || 0) - 1) }, () => ""));
  }

  async function previewFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportBusy(true);
    setImportErrors([]);
    setPreviewRows([]);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/whatsapp/campaigns", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read this workbook.");
      setPreviewRows(data.rows || []);
      setImportErrors(data.errors || []);
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : "Could not read this workbook."]);
    } finally {
      setImportBusy(false);
      event.target.value = "";
    }
  }

  async function importContacts() {
    if (!readyRows.length) return;
    setImportBusy(true);
    try {
      const res = await fetch("/api/whatsapp/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import", rows: readyRows.map(({ name, phone, email }) => ({ name, phone, ...(email ? { email } : {}) })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not import contacts.");
      setPreviewRows([]);
      setImportErrors([]);
      await refresh();
      onSent(`Imported ${data.imported} contact(s). They remain excluded from campaigns until WhatsApp marketing permission is recorded.`);
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : "Could not import contacts."]);
    } finally {
      setImportBusy(false);
    }
  }

  function toggleContact(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : current.length < 25 ? [...current, id] : current);
  }

  async function sendCampaign() {
    if (!template || !campaignName.trim() || !selectedIds.length || !connected) return;
    const confirmation = `Send “${campaignName.trim()}” to ${selectedIds.length} opted-in contact(s) from ${displayNumber || "the configured WhatsApp number"}?\n\nThe AI will send the approved marketing template and handle replies.`;
    if (!window.confirm(confirmation)) return;
    setSendBusy(true);
    requestKey.current ||= crypto.randomUUID();
    try {
      const res = await fetch("/api/whatsapp/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send", requestKey: requestKey.current, name: campaignName.trim(),
          templateName: template.name, templateLanguage: template.language,
          variableValues: variables, leadIds: selectedIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Campaign sending failed.");
      requestKey.current = null;
      onSent(data.message || `Campaign finished: ${data.sentCount} sent, ${data.failedCount} failed.`);
      await refresh();
    } catch (error) {
      setImportErrors([error instanceof Error ? error.message : "Campaign sending failed."]);
    } finally {
      setSendBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/45 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="whatsapp-campaign-title" className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[#f0f5f4] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand)] text-white"><Megaphone className="h-5 w-5" /></span>
            <div><h2 id="whatsapp-campaign-title" className="font-display text-lg font-semibold text-teal-950">AI WhatsApp campaign</h2><p className="text-xs text-teal-800/65">Send an approved offer template and let the AI handle replies.</p></div>
          </div>
          <button type="button" aria-label="Close campaign setup" onClick={onClose} className="rounded-full p-2 text-teal-800 hover:bg-teal-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
            Use test contacts in this demo. Messages use the shared configured WhatsApp number. Only contacts with recorded WhatsApp marketing permission can be sent a campaign; imported rows do not count as permission. Live outbound messages require an approved Meta marketing template.
          </div>

          <section className="rounded-xl border border-[var(--line)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-teal-950">1. Import a customer list</h3><p className="mt-1 text-xs text-teal-800/65">Excel .xlsx with Name and Phone (country code); Email is optional.</p></div><label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50 ${importBusy ? "pointer-events-none opacity-60" : ""}`}><Upload className="h-4 w-4" />{importBusy ? "Reading…" : "Choose Excel file"}<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={importBusy} onChange={previewFile} /></label></div>
            {previewRows.length > 0 && <div className="mt-3 rounded-lg bg-[#f6faf9] p-3">
              <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold text-teal-950">{readyRows.length} ready to import · {previewRows.length - readyRows.length} duplicates skipped</span><button type="button" className="font-semibold text-[var(--brand)]" disabled={importBusy || !readyRows.length} onClick={() => void importContacts()}>{importBusy ? "Importing…" : "Import contacts"}</button></div>
              <div className="max-h-36 overflow-auto text-xs"><table className="w-full text-left"><thead className="text-teal-700/70"><tr><th className="py-1">Name</th><th>Phone</th><th>Status</th></tr></thead><tbody>{previewRows.slice(0, 50).map((row, index) => <tr key={`${row.phone}-${index}`} className="border-t border-teal-100"><td className="py-1.5">{row.name}</td><td>{row.phone}</td><td>{row.status === "ready" ? "Ready" : "Already imported"}</td></tr>)}</tbody></table>{previewRows.length > 50 && <p className="pt-2 text-teal-700/65">Showing first 50 rows.</p>}</div>
            </div>}
            {importErrors.length > 0 && <ul className="mt-2 space-y-1 text-xs text-rose-700">{importErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>}
          </section>

          <section className="grid gap-4 rounded-xl border border-[var(--line)] p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h3 className="font-semibold text-teal-950">2. Choose opted-in contacts</h3>
              <div className="mt-3 flex items-center justify-between gap-2"><span className="text-xs text-teal-800/65">{eligibleContacts.length} eligible · select up to 25</span><button type="button" onClick={() => setSelectedIds(eligibleContacts.slice(0, 25).map((contact) => contact.id))} className="text-xs font-semibold text-[var(--brand)]">Select eligible</button></div>
              <input className="input mt-2 rounded-lg py-2 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers" />
              <div className="mt-2 max-h-52 divide-y divide-teal-100 overflow-y-auto rounded-lg border border-teal-100">
                {loading ? <div className="p-4 text-sm text-teal-700/65">Loading contacts…</div> : filteredContacts.length === 0 ? <div className="p-4 text-sm text-teal-700/65">No contacts yet. Import an Excel list above.</div> : filteredContacts.map((contact) => <label key={contact.id} title={contact.reason || "Eligible for marketing messages"} className={`flex items-center gap-2.5 px-3 py-2.5 text-sm ${contact.eligible ? "cursor-pointer hover:bg-teal-50" : "cursor-not-allowed bg-slate-50 text-slate-400"}`}><input type="checkbox" checked={selectedIds.includes(contact.id)} disabled={!contact.eligible || (!selectedIds.includes(contact.id) && selectedIds.length >= 25)} onChange={() => toggleContact(contact.id)} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{contact.name}</span><span className="block truncate text-[11px] opacity-70">{contact.phone} · {contact.eligible ? "Permission recorded" : contact.reason}</span></span>{selectedIds.includes(contact.id) && <Check className="h-4 w-4 text-[var(--brand)]" />}</label>)}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-teal-950">3. Set up AI sending</h3>
              <label className="block text-xs font-medium text-teal-900">Campaign name<input className="input mt-1 rounded-lg py-2 text-sm" value={campaignName} onChange={(event) => setCampaignName(event.target.value)} placeholder="e.g. Winter offer" maxLength={100} /></label>
              <label className="block text-xs font-medium text-teal-900">Approved marketing template<select className="input mt-1 rounded-lg py-2 text-sm" value={template ? `${template.name}::${template.language}` : ""} onChange={(event) => { const [name, language] = event.target.value.split("::"); setTemplate(name || "", language || ""); }}><option value="">Choose a template</option>{templates.map((item) => <option key={`${item.name}-${item.language}`} value={`${item.name}::${item.language}`}>{item.name} · {item.language}</option>)}</select></label>
              {template && Array.from({ length: Math.max(0, template.parameterCount - 1) }, (_, index) => <label key={index} className="block text-xs font-medium text-teal-900">Template value {index + 2}<input className="input mt-1 rounded-lg py-2 text-sm" value={variables[index] || ""} onChange={(event) => setVariables((current) => current.map((value, position) => position === index ? event.target.value : value))} placeholder="Offer or campaign detail" maxLength={500} /></label>)}
              <div className="rounded-lg bg-[#f0f5f4] p-3"><div className="text-[10px] font-semibold uppercase tracking-wide text-teal-700/70">Personalized preview</div><p className="mt-1.5 text-sm text-teal-950">{previewMessage}</p><p className="mt-2 text-[11px] text-teal-700/65">The AI sends only this approved template, with the customer name, then handles customer replies.</p></div>
              <button type="button" onClick={() => void sendCampaign()} disabled={loading || sendBusy || !connected || !template || !campaignName.trim() || !selectedIds.length || (template.parameterCount > 1 && variables.some((value) => !value.trim()))} className="btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg py-2.5 disabled:cursor-not-allowed disabled:opacity-50">{sendBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{sendBusy ? "AI is sending…" : `Start campaign${selectedIds.length ? ` · ${selectedIds.length}` : ""}`}</button>
              {!connected && <p className="text-xs text-rose-700">Connect WhatsApp before starting a campaign.</p>}
              {!templates.length && <p className="text-xs text-rose-700">No approved marketing templates are available for this number.</p>}
            </div>
          </section>

          {campaigns.length > 0 && <section className="rounded-xl border border-[var(--line)] p-4">
            <h3 className="font-semibold text-teal-950">Recent AI campaigns</h3>
            <div className="mt-2 divide-y divide-teal-100">
              {campaigns.map((campaign) => <div key={campaign.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <span className="font-medium text-teal-950">{campaign.name}</span>
                <span className="text-teal-700/70">{campaign.sentCount}/{campaign.recipientCount} sent · {campaign.failedCount} failed · {campaign.status}</span>
              </div>)}
            </div>
          </section>}
        </div>
      </section>
    </div>
  );
}
