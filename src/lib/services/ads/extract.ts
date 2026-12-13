import { ExtractedVariablesSchema, type ExtractedVariables } from "./types";

function getGeminiKey() {
  return process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_AI_API_KEY?.trim() || "";
}

function getGroqKey() {
  return process.env.GROQ_API_KEY?.trim() || "";
}

function isMockAiEnabled() {
  return process.env.USE_MOCK_AI !== "false";
}

function parseJsonLoose(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

const EXTRACT_SYSTEM = `You extract structured advertising variables from ad creative copy.
Return ONLY valid JSON matching this shape (use null when unknown — never invent):
{
  "industry": string|null,
  "subIndustry": string|null,
  "productOrService": string|null,
  "targetAudience": string|null,
  "customerProblem": string|null,
  "customerDesire": string|null,
  "marketingAngle": string|null,
  "hookCategory": string|null,
  "hook": string|null,
  "offerType": string|null,
  "offer": string|null,
  "cta": string|null,
  "tone": string|null,
  "emotionalTrigger": string|null,
  "creativeFormat": string|null,
  "visualStyle": string|null,
  "funnelStage": string|null,
  "landingIntent": string|null,
  "complianceFlags": string[],
  "notes": string|null
}
hookCategory examples: curiosity, urgency, social_proof, problem_agitation, offer_first, authority, desire, local_authority
funnelStage examples: awareness, consideration, conversion, retention
Do not copy the ad verbatim into notes. Prefer short phrases.`;

/** Rule-based extraction used for mock/offline and as a safe fallback. */
export function extractVariablesRules(input: {
  headline?: string | null;
  primaryText?: string | null;
  description?: string | null;
  cta?: string | null;
  industry?: string | null;
  creativeFormat?: string | null;
}): ExtractedVariables {
  const headline = (input.headline || "").trim();
  const body = (input.primaryText || "").trim();
  const text = `${headline} ${body} ${input.description || ""}`.toLowerCase();

  let hookCategory: string | null = null;
  if (/\b(free|limited|this week|ends|today|spots)\b/.test(text)) hookCategory = "urgency";
  else if (/\b(wondering|ready|looking for|tired of)\b/.test(text)) hookCategory = "curiosity";
  else if (/\b(customers|reviews|rated|loved|favourite|favorite)\b/.test(text)) hookCategory = "social_proof";
  else if (/\b(problem|struggle|busy|hard|stuck)\b/.test(text)) hookCategory = "problem_agitation";
  else if (headline) hookCategory = "offer_first";

  let offerType: string | null = null;
  let offer: string | null = null;
  if (/\bfree trial\b/.test(text)) {
    offerType = "Free trial";
    offer = "Free trial";
  } else if (/\bfree (shipping|quote|valuation|consult|demo)\b/.test(text)) {
    const m = text.match(/\bfree (shipping|quote|valuation|consult|demo)\b/);
    offerType = m ? `Free ${m[1]}` : "Free offer";
    offer = offerType;
  } else if (/\b(discount|% off|special|package)\b/.test(text)) {
    offerType = "Promo offer";
    offer = "Promotional package";
  }

  const complianceFlags: string[] = [];
  if (/\bguaranteed|miracle|100%\s*results\b/.test(text)) complianceFlags.push("outcome_guarantee");
  if (/\bvote|election|ballot\b/.test(text)) complianceFlags.push("political");

  const funnelStage = /\b(book|sign up|shop|get quote|buy)\b/.test(text)
    ? "conversion"
    : /\blearn|discover|explore\b/.test(text)
      ? "consideration"
      : "awareness";

  const result: ExtractedVariables = {
    industry: input.industry || null,
    subIndustry: null,
    productOrService: null,
    targetAudience: null,
    customerProblem: null,
    customerDesire: null,
    marketingAngle: hookCategory ? `${hookCategory.replace(/_/g, " ")} angle` : null,
    hookCategory,
    hook: headline || null,
    offerType,
    offer,
    cta: input.cta || null,
    tone: null,
    emotionalTrigger: hookCategory,
    creativeFormat: input.creativeFormat || null,
    visualStyle: null,
    funnelStage,
    landingIntent: funnelStage === "conversion" ? "convert" : "learn_more",
    complianceFlags,
    notes: null,
    fieldEvidence: {
      hook: { value: headline || null, confidence: headline ? 0.7 : 0, evidence: "headline" },
      offer: { value: offer, confidence: offer ? 0.55 : 0, evidence: offer ? "keyword_match" : null },
    },
  };

  return ExtractedVariablesSchema.parse(result);
}

async function extractWithGemini(promptUser: string): Promise<{ vars: ExtractedVariables; model: string }> {
  const key = getGeminiKey();
  if (!key) throw new Error("No Gemini key");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `${EXTRACT_SYSTEM}\n\nAd copy:\n${promptUser}` }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini extract failed: ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  const parsed = ExtractedVariablesSchema.parse(parseJsonLoose(text));
  return { vars: parsed, model };
}

async function extractWithGroq(promptUser: string): Promise<{ vars: ExtractedVariables; model: string }> {
  const key = getGroqKey();
  if (!key) throw new Error("No Groq key");
  const model = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: EXTRACT_SYSTEM },
        { role: "user", content: promptUser },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Groq extract failed: ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || "";
  const parsed = ExtractedVariablesSchema.parse(parseJsonLoose(text));
  return { vars: parsed, model };
}

export async function extractAdVariables(input: {
  headline?: string | null;
  primaryText?: string | null;
  description?: string | null;
  cta?: string | null;
  industry?: string | null;
  creativeFormat?: string | null;
}): Promise<{ variables: ExtractedVariables; model: string | null; source: "gemini" | "groq" | "rules" }> {
  const rules = extractVariablesRules(input);
  const promptUser = JSON.stringify(
    {
      headline: input.headline,
      primaryText: input.primaryText,
      description: input.description,
      cta: input.cta,
      industryHint: input.industry,
      creativeFormat: input.creativeFormat,
    },
    null,
    2
  );

  if (isMockAiEnabled()) {
    return { variables: rules, model: null, source: "rules" };
  }

  if (getGeminiKey()) {
    try {
      const { vars, model } = await extractWithGemini(promptUser);
      return {
        variables: { ...rules, ...vars, complianceFlags: vars.complianceFlags ?? rules.complianceFlags },
        model,
        source: "gemini",
      };
    } catch {
      // try groq
    }
  }

  if (getGroqKey()) {
    try {
      const { vars, model } = await extractWithGroq(promptUser);
      return {
        variables: { ...rules, ...vars, complianceFlags: vars.complianceFlags ?? rules.complianceFlags },
        model,
        source: "groq",
      };
    } catch {
      // fall through
    }
  }

  return { variables: rules, model: null, source: "rules" };
}
