import { normalizePhone } from "./cloud";

export function normalizeImportedPhone(value: string) {
  const trimmed = value.trim();
  const withPlus = trimmed.startsWith("00") ? `+${trimmed.slice(2)}` : trimmed.startsWith("+") ? trimmed : `+${trimmed}`;
  const normalized = normalizePhone(withPlus);
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0") ? normalized : "";
}

export function hasMarketingConsent(lead: {
  optIn: boolean;
  doNotContact: boolean;
  status: string;
  whatsAppMarketingOptInAt: Date | null;
}) {
  return lead.optIn && Boolean(lead.whatsAppMarketingOptInAt) && !lead.doNotContact && lead.status !== "DO_NOT_CONTACT";
}

export function isSupportedMarketingTemplate(template: {
  body: string;
  parameterCount: number;
  headerFormat?: string;
  headerHasVariables?: boolean;
  unsupportedComponents?: boolean;
}) {
  return !/\{\{(?!\d+\})[^}]+\}\}/.test(template.body)
    && (template.parameterCount === 0 || /\{\{1\}\}/.test(template.body))
    && (!template.headerFormat || template.headerFormat === "TEXT")
    && !template.headerHasVariables
    && !template.unsupportedComponents;
}
