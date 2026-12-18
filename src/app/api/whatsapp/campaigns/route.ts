export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { prisma } from "@/lib/db";
import { hasMarketingConsent, isSupportedMarketingTemplate, normalizeImportedPhone } from "@/lib/services/whatsapp/campaign-utils";
import { parseXlsxContacts } from "@/lib/services/whatsapp/xlsx-contacts";
import {
  getConnectionSnapshot,
  isLiveWhatsAppCloudEnabled,
  listMessageTemplates,
  normalizePhone,
  resolveWhatsAppCredentials,
  sendCloudTemplate,
} from "@/lib/services/whatsapp";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;
const MAX_CAMPAIGN_RECIPIENTS = 25;

type ContactRow = { name: string; phone: string; email?: string };

const importSchema = z.object({
  action: z.literal("import"),
  rows: z.array(z.object({ name: z.string().trim().min(1).max(120), phone: z.string().min(8).max(16), email: z.string().email().max(254).optional() })).min(1).max(MAX_IMPORT_ROWS),
}).strict();

const sendSchema = z.object({
  action: z.literal("send"),
  requestKey: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  templateName: z.string().trim().min(1).max(200),
  templateLanguage: z.string().trim().min(2).max(20),
  variableValues: z.array(z.string().max(500)).max(20),
  leadIds: z.array(z.string().min(1)).min(1).max(MAX_CAMPAIGN_RECIPIENTS),
}).strict();

export async function GET() {
  try {
    const session = await requireSession();
    const [connection, leads, campaigns, otherWorkspaceLeads] = await Promise.all([
      getConnectionSnapshot(session.id),
      prisma.lead.findMany({
        where: { userId: session.id, phone: { not: null } },
        select: {
          id: true, name: true, phone: true, email: true, optIn: true, doNotContact: true,
          status: true, whatsAppMarketingOptInAt: true,
          conversation: { select: { id: true, status: true, optOutAt: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.whatsAppCampaign.findMany({
        where: { userId: session.id },
        include: { recipients: { select: { status: true, errorMessage: true, lead: { select: { name: true, phone: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.lead.findMany({ where: { userId: { not: session.id }, phone: { not: null } }, select: { phone: true } }),
    ]);
    const creds = await resolveWhatsAppCredentials(session.id);
    const templates = await listMessageTemplates(
      connection.wabaId || creds.wabaId || undefined,
      creds.accessToken
    );
    const otherPhones = new Set(otherWorkspaceLeads.map((lead) => normalizePhone(lead.phone)));
    return jsonOk({
      connection,
      templates: templates.filter((template) => template.status === "APPROVED" && template.category.toUpperCase() === "MARKETING" && isSupportedMarketingTemplate(template)),
      contacts: leads.map((lead) => ({
        id: lead.id, name: lead.name, phone: lead.phone, email: lead.email,
        eligible: hasMarketingConsent(lead) && lead.conversation?.status !== "CLOSED" && !lead.conversation?.optOutAt && !otherPhones.has(normalizePhone(lead.phone)),
        reason: otherPhones.has(normalizePhone(lead.phone)) ? "Phone number is already linked to another workspace on the shared WhatsApp number" : !hasMarketingConsent(lead) ? "WhatsApp marketing permission not recorded" : lead.conversation?.optOutAt ? "Customer opted out" : lead.conversation?.status === "CLOSED" ? "Conversation closed" : null,
      })),
      campaigns,
      maxRecipients: MAX_CAMPAIGN_RECIPIENTS,
      liveCloud: isLiveWhatsAppCloudEnabled(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return jsonError("Excel file required.");
      if (file.size > MAX_UPLOAD_BYTES) return jsonError("Excel file must be 4 MB or smaller.");
      if (!file.name.toLowerCase().endsWith(".xlsx")) return jsonError("Upload an .xlsx Excel file.");
      const parsed = parseXlsxContacts(new Uint8Array(await file.arrayBuffer()));
      const phones = new Set<string>();
      const existing = await prisma.lead.findMany({ where: { userId: session.id, phone: { not: null } }, select: { phone: true } });
      const existingPhones = new Set(existing.map((row) => normalizePhone(row.phone)));
      const preview = parsed.rows.map((row) => {
        if (phones.has(row.phone) || existingPhones.has(row.phone)) return { ...row, status: "duplicate" as const };
        phones.add(row.phone);
        return { ...row, status: "ready" as const };
      });
      return jsonOk({ rows: preview, errors: parsed.errors, importableCount: preview.filter((row) => row.status === "ready").length });
    }

    const body = await req.json();
    if (body?.action === "import") {
      const { rows } = importSchema.parse(body);
      const inserted: Array<{ id: string; name: string; phone: string }> = [];
      const skipped: string[] = [];
      for (const row of rows) {
        const phone = normalizeImportedPhone(row.phone);
        if (!phone) { skipped.push(row.phone); continue; }
        const existing = await prisma.lead.findFirst({ where: { userId: session.id, phone } });
        if (existing) { skipped.push(phone); continue; }
        const lead = await prisma.lead.create({
          data: {
            userId: session.id, name: row.name.trim(), phone,
            email: row.email?.trim() || null, source: "whatsapp_excel_import", status: "NEW",
            optIn: false, doNotContact: false,
          },
          select: { id: true, name: true, phone: true },
        });
        inserted.push({ ...lead, phone: lead.phone || phone });
      }
      return jsonOk({ imported: inserted.length, skipped: skipped.length, contacts: inserted });
    }

    const input = sendSchema.parse(body);
    const existingCampaign = await prisma.whatsAppCampaign.findUnique({ where: { requestKey: input.requestKey } });
    if (existingCampaign) {
      if (existingCampaign.userId !== session.id) return jsonError("Campaign not found.", 404);
      return jsonOk({
        campaign: existingCampaign,
        duplicateRequest: true,
        sentCount: existingCampaign.sentCount,
        failedCount: existingCampaign.failedCount,
        message: "This campaign request was already processed. No additional messages were sent.",
      });
    }

    const creds = await resolveWhatsAppCredentials(session.id);
    const [connection, templates, leads] = await Promise.all([
      prisma.whatsAppConnection.findUnique({ where: { userId: session.id } }),
      listMessageTemplates(creds.wabaId || undefined, creds.accessToken),
      prisma.lead.findMany({
        where: { userId: session.id, id: { in: input.leadIds } },
        include: { conversation: true },
      }),
    ]);
    if (connection?.status !== "CONNECTED") return jsonError("Connect WhatsApp before sending a campaign.", 409);
    if (leads.length !== input.leadIds.length) return jsonError("One or more selected contacts were not found.", 404);
    const template = templates.find((row) => row.name === input.templateName && row.language === input.templateLanguage && row.status === "APPROVED" && row.category.toUpperCase() === "MARKETING");
    if (!template || !isSupportedMarketingTemplate(template)) return jsonError("Choose a supported approved WhatsApp marketing template with positional body variables.", 409);
    const otherWorkspaceLeads = await prisma.lead.findMany({ where: { userId: { not: session.id }, phone: { not: null } }, select: { phone: true } });
    const otherPhones = new Set(otherWorkspaceLeads.map((lead) => normalizePhone(lead.phone)));

    for (const lead of leads) {
      if (!hasMarketingConsent(lead)) return jsonError(`${lead.name} does not have recorded WhatsApp marketing permission.`, 409);
      if (otherPhones.has(normalizePhone(lead.phone))) return jsonError(`${lead.name} shares a phone number with another workspace; sending is blocked while using the shared WhatsApp number.`, 409);
      if (lead.conversation?.optOutAt || lead.conversation?.status === "CLOSED" || lead.status === "DO_NOT_CONTACT") {
        return jsonError(`${lead.name} is opted out or has a closed conversation.`, 409);
      }
      if (lead.conversation?.status === "MANUAL") return jsonError(`${lead.name} is currently assigned to a human agent.`, 409);
    }

    if (template.parameterCount > 0 && input.variableValues.length < template.parameterCount - 1) {
      return jsonError(`This template needs ${template.parameterCount - 1} campaign value(s) after the customer name.`, 400);
    }
    if (input.variableValues.some((value) => !value.trim())) {
      return jsonError("Fill in every template value before sending.", 400);
    }
    const previewBody = template.body || `[template:${template.name}]`;
    const campaign = await prisma.whatsAppCampaign.create({
      data: {
        userId: session.id,
        requestKey: input.requestKey,
        name: input.name,
        templateName: template.name,
        templateLanguage: template.language,
        templateBody: previewBody,
        status: "sending",
        recipientCount: leads.length,
        recipients: { create: leads.map((lead) => ({ leadId: lead.id, conversationId: lead.conversation?.id ?? null })) },
      },
      include: { recipients: true },
    });

    let sentCount = 0;
    let failedCount = 0;
    for (const recipient of campaign.recipients) {
      const lead = leads.find((row) => row.id === recipient.leadId)!;
      const currentLead = await prisma.lead.findFirst({
        where: { id: lead.id, userId: session.id },
        include: { conversation: true },
      });
      if (!currentLead || !hasMarketingConsent(currentLead) || currentLead.conversation?.optOutAt || currentLead.conversation?.status === "CLOSED") {
        await prisma.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data: { status: "skipped", errorMessage: "Permission or conversation status changed before send.", processedAt: new Date() } });
        failedCount += 1;
        continue;
      }

      const conversation = currentLead.conversation || await prisma.whatsAppConversation.create({
        data: { userId: session.id, leadId: currentLead.id, status: "AI_ACTIVE", serviceWindowExpiresAt: null },
      });
      await prisma.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data: { status: "sending", conversationId: conversation.id } });

      const params = template.parameterCount
        ? [lead.name, ...input.variableValues].slice(0, template.parameterCount)
        : [];
      const rendered = params.reduce((text, value, paramIndex) => text.replaceAll(`{{${paramIndex + 1}}}`, value), previewBody);
      let result;
      try {
        result = await sendCloudTemplate({
          toPhone: currentLead.phone || "",
          templateName: template.name,
          languageCode: template.language,
          bodyParams: params,
          phoneNumberId: connection.phoneNumberId || creds.phoneNumberId || undefined,
          accessToken: creds.accessToken,
        });
      } catch (error) {
        result = {
          providerMessageId: "",
          deliveryStatus: "failed" as const,
          mock: !isLiveWhatsAppCloudEnabled(),
          errorMessage: error instanceof Error ? error.message : "WhatsApp send failed.",
        };
      }
      const message = await prisma.whatsAppMessage.create({
        data: {
          conversationId: conversation.id,
          campaignRecipientId: recipient.id,
          direction: "outbound",
          sender: "AI",
          content: `[template:${template.name}] ${rendered}`,
          providerMessageId: result.deliveryStatus === "failed" ? null : result.providerMessageId,
          deliveryStatus: result.deliveryStatus,
        },
      });
      await prisma.whatsAppConversation.update({ where: { id: conversation.id }, data: { lastMessageAt: message.createdAt } });
      if (result.deliveryStatus === "failed") {
        failedCount += 1;
        await prisma.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data: { status: "failed", errorMessage: result.errorMessage || "WhatsApp send failed.", processedAt: new Date() } });
      } else {
        sentCount += 1;
        await prisma.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data: { status: "sent", processedAt: new Date() } });
      }
    }

    const status = failedCount === 0 ? "completed" : sentCount === 0 ? "failed" : "partial";
    const updated = await prisma.whatsAppCampaign.update({ where: { id: campaign.id }, data: { status, sentCount, failedCount } });
    return jsonOk({ campaign: updated, sentCount, failedCount, message: isLiveWhatsAppCloudEnabled() ? "Campaign sending finished." : "Demo campaign completed. No WhatsApp messages were sent." });
  } catch (error) {
    return handleApiError(error);
  }
}
