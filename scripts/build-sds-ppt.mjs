import PptxGenJS from "pptxgenjs";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const TEAL = "0F766E";
const TEAL_DEEP = "0A5C56";
const TEAL_DARK = "042F2E";
const ORANGE = "EA580C";
const INK = "0C1A1A";
const MUTED = "2E3B3D";
const SURFACE = "F4F7F6";
const LINE = "D7E0DE";
const MINT = "ECFDF5";
const PEACH = "FFF1E7";
const WHITE = "FFFFFF";
const FONT = "Verdana";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIAG = join(ROOT, "report", "architecture_diagrams", "png");
const diagram = (name) => {
  const p = join(DIAG, name);
  if (!existsSync(p)) throw new Error(`Missing diagram: ${p}`);
  return p;
};

const pptx = new PptxGenJS();
pptx.layout = "LAYOUT_WIDE";
pptx.author = "Majid Farooq Qureshi & Habib Ur Rehman";
pptx.company = "COMSATS University Islamabad";
pptx.title = "Campaignly.AI - Software Design Specification";

const W = 13.33;
const H = 7.5;

const shadow = () => ({ type: "outer", color: "0C1A1A", blur: 10, offset: 2, angle: 90, opacity: 0.1 });
const NO_LINE = () => ({ type: "none" });

let slideNo = 0;

function logoMark(slide, x, y, s) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w: s, h: s, rectRadius: 0.22,
    fill: { color: TEAL }, line: NO_LINE(),
  });
  const u = s / 64;
  slide.addShape(pptx.ShapeType.rect, { x: x + 12 * u, y: y + 34 * u, w: 5.5 * u, h: 12 * u, fill: { color: MINT }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.rect, { x: x + 21 * u, y: y + 26 * u, w: 5.5 * u, h: 20 * u, fill: { color: MINT }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.rect, { x: x + 30 * u, y: y + 18 * u, w: 5.5 * u, h: 28 * u, fill: { color: MINT }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.rect, { x: x + 39 * u, y: y + 10 * u, w: 5.5 * u, h: 36 * u, fill: { color: ORANGE }, line: NO_LINE() });
}

function contentSlide(kicker, title) {
  slideNo += 1;
  const slide = pptx.addSlide();
  slide.background = { color: SURFACE };

  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 1.38, fill: { color: TEAL_DARK }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 1.38, w: W, h: 0.07, fill: { color: ORANGE }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.ellipse, { x: W - 2.6, y: -1.5, w: 3.2, h: 3.2, fill: { color: TEAL_DEEP }, line: NO_LINE() });

  slide.addText(kicker.toUpperCase(), {
    x: 0.55, y: 0.17, w: 9, h: 0.32,
    fontFace: FONT, fontSize: 11.5, bold: true, color: "5EEAD4", charSpacing: 2,
  });
  slide.addText(title, {
    x: 0.52, y: 0.52, w: 10.6, h: 0.78,
    fontFace: FONT, fontSize: 27, bold: true, color: WHITE,
  });

  logoMark(slide, W - 1.4, 0.34, 0.72);

  slide.addShape(pptx.ShapeType.rect, { x: 0, y: H - 0.46, w: W, h: 0.46, fill: { color: WHITE }, line: NO_LINE() });
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: H - 0.46, w: W, h: 0.02, fill: { color: LINE }, line: NO_LINE() });
  slide.addText("Campaignly.AI  |  SDS Presentation 2026-27", {
    x: 0.5, y: H - 0.42, w: 9, h: 0.38, fontFace: FONT, fontSize: 11, color: MUTED, valign: "middle",
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: W - 1.05, y: H - 0.4, w: 0.58, h: 0.32, rectRadius: 0.06,
    fill: { color: TEAL }, line: NO_LINE(),
  });
  slide.addText(String(slideNo).padStart(2, "0"), {
    x: W - 1.05, y: H - 0.4, w: 0.58, h: 0.32,
    fontFace: FONT, fontSize: 12, bold: true, color: WHITE, align: "center", valign: "middle",
  });

  return slide;
}

function card(slide, { x, y, w, h, fill = WHITE, border = LINE }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.06,
    fill: { color: fill }, line: { color: border, width: 1 }, shadow: shadow(),
  });
}

function chip(slide, { x, y, w = 0.48, h = 0.48, label, fill = TEAL, color = WHITE, size = 14 }) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.1, fill: { color: fill }, line: NO_LINE() });
  slide.addText(label, { x, y, w, h, fontFace: FONT, fontSize: size, bold: true, color, align: "center", valign: "middle" });
}

function tag(slide, { x, y, w, h = 0.32, label, orange = false, size = 11 }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.07, fill: { color: orange ? PEACH : MINT }, line: NO_LINE(),
  });
  slide.addText(label, {
    x, y, w, h, fontFace: FONT, fontSize: size, bold: true, color: orange ? ORANGE : TEAL_DEEP, align: "center", valign: "middle",
  });
}

const bullets = (items, size) =>
  items.map((t) => ({ text: t, options: { bullet: { code: "25AA", indent: 14 }, color: MUTED, fontSize: size, breakLine: true } }));

const LIST = { fontFace: FONT, valign: "top" };

function framedImage(slide, { path, pw, ph, x, y, w, h, pad = 0.12 }) {
  card(slide, { x, y, w, h });
  const bw = w - pad * 2;
  const bh = h - pad * 2;
  const scale = Math.min(bw / pw, bh / ph);
  const iw = pw * scale;
  const ih = ph * scale;
  slide.addImage({ path, x: x + pad + (bw - iw) / 2, y: y + pad + (bh - ih) / 2, w: iw, h: ih });
}

/* ------------------------------------------------------------------ */
/* Slide 1 - Title                                                     */
/* ------------------------------------------------------------------ */
{
  const s = pptx.addSlide();
  s.background = { color: TEAL_DARK };
  s.addShape(pptx.ShapeType.ellipse, { x: -2.2, y: -2.4, w: 6.5, h: 6.5, fill: { color: TEAL_DEEP }, line: NO_LINE() });
  s.addShape(pptx.ShapeType.ellipse, { x: W - 3.1, y: H - 3.0, w: 5.4, h: 5.4, fill: { color: TEAL_DEEP }, line: NO_LINE() });
  s.addShape(pptx.ShapeType.ellipse, { x: W - 1.9, y: -1.1, w: 2.6, h: 2.6, fill: { color: TEAL }, line: NO_LINE() });
  s.addShape(pptx.ShapeType.rect, { x: 0, y: H - 0.18, w: W, h: 0.18, fill: { color: ORANGE }, line: NO_LINE() });

  logoMark(s, 0.95, 0.72, 1.1);

  s.addText("SOFTWARE DESIGN SPECIFICATION  |  PHASE 1", {
    x: 0.95, y: 2.05, w: 10, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: "5EEAD4", charSpacing: 2.5,
  });
  s.addText("Campaignly.AI", {
    x: 0.9, y: 2.42, w: 10, h: 1.15, fontFace: FONT, fontSize: 60, bold: true, color: WHITE,
  });
  s.addShape(pptx.ShapeType.rect, { x: 0.95, y: 3.6, w: 1.6, h: 0.08, fill: { color: ORANGE }, line: NO_LINE() });
  s.addText("Architecture, design models and 30% implementation progress.", {
    x: 0.9, y: 3.85, w: 10.5, h: 0.5, fontFace: FONT, fontSize: 20, color: "C3E6E1",
  });

  const people = [
    ["Team Members", "Majid Farooq Qureshi   FA23-BCS-045\nHabib Ur Rehman   FA23-BCS-116"],
    ["Supervisor", "Ms. Saadia Maqbool"],
    ["Programme", "BS Computer Science (2023-2027)\nCOMSATS University Islamabad"],
  ];
  people.forEach(([label, value], i) => {
    const x = 0.95 + i * 3.85;
    s.addShape(pptx.ShapeType.rect, { x, y: 5.2, w: 0.06, h: 1.3, fill: { color: ORANGE }, line: NO_LINE() });
    s.addText(label.toUpperCase(), { x: x + 0.2, y: 5.18, w: 3.4, h: 0.28, fontFace: FONT, fontSize: 11, bold: true, color: "5EEAD4", charSpacing: 1.5 });
    s.addText(value, { x: x + 0.2, y: 5.46, w: 3.5, h: 1.0, fontFace: FONT, fontSize: 11, color: WHITE, valign: "top", lineSpacing: 20 });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 2 - Project Recap: Problem & Solution                         */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Project Recap", "Problem and Proposed Solution");

  card(s, { x: 0.55, y: 1.72, w: 6.0, h: 4.95 });
  s.addShape(pptx.ShapeType.rect, { x: 0.55, y: 1.72, w: 6.0, h: 0.09, fill: { color: ORANGE }, line: NO_LINE() });
  chip(s, { x: 0.8, y: 2.0, label: "01", fill: ORANGE });
  s.addText("The problem", { x: 1.45, y: 2.0, w: 4.8, h: 0.48, fontFace: FONT, fontSize: 20, bold: true, color: INK, valign: "middle" });
  s.addText(bullets([
    "SMBs struggle to produce Meta-ready creatives and compliant ad copy without specialists.",
    "Ads Manager and Marketing API setup cause failed deploys, overspend and policy rejections.",
    "Leads wait hours on WhatsApp because follow-up is manual and unprioritised.",
    "No single guided path from brand profile to deployed ad and timely nurture.",
  ], 14), { x: 0.85, y: 2.7, w: 5.4, h: 3.6, ...LIST, lineSpacing: 24 });

  card(s, { x: 6.75, y: 1.72, w: 6.0, h: 4.95 });
  s.addShape(pptx.ShapeType.rect, { x: 6.75, y: 1.72, w: 6.0, h: 0.09, fill: { color: TEAL }, line: NO_LINE() });
  chip(s, { x: 7.0, y: 2.0, label: "02", fill: TEAL });
  s.addText("The solution", { x: 7.65, y: 2.0, w: 4.8, h: 0.48, fontFace: FONT, fontSize: 20, bold: true, color: INK, valign: "middle" });
  s.addText(bullets([
    "Campaignly.AI: AI SaaS that guides owners from onboarding to Meta-ready ads and WhatsApp nurture.",
    "Research-grounded copy with Bradley policy checks before owner review.",
    "Tenant-isolated workspace with session auth, entitlements and plan gates.",
    "Owner confirmation on deploy; AI replies with intent scoring and human takeover.",
  ], 14), { x: 7.05, y: 2.7, w: 5.4, h: 3.6, ...LIST, lineSpacing: 24 });
}

/* ------------------------------------------------------------------ */
/* Slide 3 - Project Recap: Key Modules                                */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Project Recap", "Key Modules");

  const modules = [
    ["01", "Business Onboarding", "Wizard, brand, tone, location"],
    ["02", "AI Ad Generation", "RAG copy, Bradley filter"],
    ["03", "Media Studio", "Upload, resize, captions"],
    ["04", "Meta Campaigns", "OAuth, deploy, sync"],
    ["05", "Lead Management", "Sync, encrypt, filters"],
    ["06", "WhatsApp Nurture", "Replies, score, takeover"],
    ["07", "Billing", "Stripe plans and credits"],
    ["08", "Admin Ops", "Users, jobs, dataset"],
    ["09", "Marketing Site", "Landing, pricing, diagnostic"],
    ["10", "Authentication", "Email, Google, sessions"],
  ];
  modules.forEach(([num, title, body], i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = 0.55 + col * 2.5;
    const y = 1.78 + row * 2.45;
    const accent = (col + row) % 2 === 0 ? TEAL : ORANGE;
    card(s, { x, y, w: 2.38, h: 2.25 });
    s.addShape(pptx.ShapeType.rect, { x, y, w: 2.38, h: 0.09, fill: { color: accent }, line: NO_LINE() });
    chip(s, { x: x + 0.94, y: y + 0.28, w: 0.5, h: 0.5, label: num, fill: accent, size: 13 });
    s.addText(title, { x: x + 0.12, y: y + 0.95, w: 2.14, h: 0.55, fontFace: FONT, fontSize: 13.5, bold: true, color: INK, align: "center", valign: "middle" });
    s.addText(body, { x: x + 0.14, y: y + 1.5, w: 2.1, h: 0.55, fontFace: FONT, fontSize: 11, color: MUTED, align: "center", valign: "top" });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 4 - SRS Evaluation Feedback & Changes                         */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("SRS Evaluation", "Feedback and Design Changes");

  const items = [
    ["Scope focus", "Evaluation narrowed to a 30% narrative slice: M10 auth, M01 onboarding, M02 ad generation and M06 WhatsApp nurturing.", TEAL],
    ["Retrieval design", "Proposed Pinecone / published vector dataset deferred; Phase 1 uses SQLite JSON embeddings with cosine similarity in app code.", ORANGE],
    ["Integrations", "Meta deploy and Stripe checkout stay mock-hybrid for demos; live-capable adapters exist where keys and review allow.", TEAL],
    ["Architecture wording", "Documented as client–server with a layered modular monolith — not strict layers or microservices.", ORANGE],
  ];
  items.forEach(([t, b, accent], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 0.55 + col * 6.22;
    const y = 1.72 + row * 2.45;
    card(s, { x, y, w: 5.98, h: 2.25 });
    s.addShape(pptx.ShapeType.rect, { x, y, w: 0.09, h: 2.25, fill: { color: accent }, line: NO_LINE() });
    chip(s, { x: x + 0.32, y: y + 0.28, label: String(i + 1), fill: accent });
    s.addText(t, { x: x + 0.95, y: y + 0.28, w: 4.7, h: 0.48, fontFace: FONT, fontSize: 17, bold: true, color: INK, valign: "middle" });
    s.addText(b, { x: x + 0.32, y: y + 0.95, w: 5.4, h: 1.1, ...LIST, fontSize: 13.5, color: MUTED, lineSpacing: 20 });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 5 - System Architecture                                       */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Architecture", "Conceptual System Architecture");

  framedImage(s, {
    path: diagram("01_system_architecture.png"),
    pw: 4100, ph: 2900,
    x: 0.45, y: 1.62, w: 8.15, h: 5.3, pad: 0.08,
  });

  card(s, { x: 8.8, y: 1.62, w: 4.05, h: 5.3 });
  s.addText("Components", { x: 9.0, y: 1.78, w: 3.7, h: 0.36, fontFace: FONT, fontSize: 15, bold: true, color: INK });
  const comps = [
    ["Frontend", "Next.js 15 / React"],
    ["API", "Route Handlers + Zod"],
    ["Auth", "JWT + bcrypt / Google"],
    ["Database", "Prisma + SQLite"],
    ["Admin", "requireAdmin()"],
    ["AI", "Gemini / Groq adapters"],
    ["WhatsApp", "Cloud API + HMAC"],
    ["Billing", "Mock Stripe path"],
  ];
  comps.forEach(([k, v], i) => {
    const y = 2.25 + i * 0.52;
    tag(s, { x: 9.0, y: y + 0.05, w: 1.35, h: 0.34, label: k, orange: i % 2 === 1, size: 10 });
    s.addText(v, { x: 10.45, y, w: 2.2, h: 0.44, fontFace: FONT, fontSize: 12, color: MUTED, valign: "middle" });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 6 - Architecture tech & security                              */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Architecture", "Technologies and Security");

  const head = ["Component", "Technology", "Security / boundary"];
  const rows = [
    ["Frontend", "Next.js 15, React 19, Tailwind", "HTTP-only session cookie; HTTPS at deploy"],
    ["Backend API", "App Router handlers, Zod", "Session guards, role checks, userId filters"],
    ["Authentication", "jose JWT, bcryptjs, Google OAuth", "SameSite=Lax; Secure cookie; ADMIN guard"],
    ["Database", "Prisma 5 / SQLite", "FK/unique constraints; app-level tenancy"],
    ["Admin panel", "Same Next.js app", "requireAdmin(); no 2FA yet"],
    ["AI / research", "Gemini, Groq, local fallbacks", "Server keys; tenant-scoped retrieval"],
    ["WhatsApp", "Cloud API or mock adapter", "HMAC verify; consent and takeover gates"],
    ["Payments", "Mock Stripe Checkout", "Server-side prices; no card storage"],
  ];
  const tableRows = [
    head.map((h) => ({ text: h, options: { fill: TEAL_DARK, color: WHITE, bold: true, fontSize: 13, valign: "middle" } })),
    ...rows.map((r, i) =>
      r.map((cell, c) => ({
        text: cell,
        options: {
          fill: i % 2 === 0 ? WHITE : "EEF4F3",
          color: c === 0 ? INK : MUTED,
          bold: c === 0,
          fontSize: 12,
          valign: "middle",
        },
      })),
    ),
  ];
  s.addTable(tableRows, {
    x: 0.55, y: 1.72, w: 12.2, colW: [2.4, 4.2, 5.6], rowH: 0.52,
    border: { type: "solid", color: LINE, pt: 1 }, fontFace: FONT, margin: 0.08,
  });
}

/* ------------------------------------------------------------------ */
/* Slide 7 - Architecture Style / Pattern                              */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Architecture Pattern", "Client–Server + Layered Modular Monolith");

  framedImage(s, {
    path: diagram("02_architecture_pattern.png"),
    pw: 3625, ph: 2700,
    x: 0.45, y: 1.62, w: 7.6, h: 5.3, pad: 0.08,
  });

  card(s, { x: 8.25, y: 1.62, w: 4.6, h: 5.3 });
  s.addShape(pptx.ShapeType.rect, { x: 8.25, y: 1.62, w: 4.6, h: 0.09, fill: { color: TEAL }, line: NO_LINE() });
  s.addText("Why this pattern", { x: 8.5, y: 1.88, w: 4.15, h: 0.4, fontFace: FONT, fontSize: 16, bold: true, color: INK });
  s.addText(bullets([
    "One Next.js deploy for UI, APIs and jobs — fits a small FYP team.",
    "Shared auth and Prisma access avoid duplicated integration work.",
    "Presentation → routes → services → adapters keep responsibilities clear.",
    "Adapters isolate Meta, WhatsApp, AI and Stripe so mocks stay replaceable.",
  ], 13), { x: 8.5, y: 2.4, w: 4.15, h: 2.6, ...LIST, lineSpacing: 22 });

  s.addText("Not claimed", { x: 8.5, y: 5.1, w: 4.15, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: ORANGE });
  s.addText(bullets([
    "Not strict layered (routes may call Prisma).",
    "Not microservices or classical MVC.",
  ], 12.5), { x: 8.5, y: 5.5, w: 4.15, h: 1.1, ...LIST, lineSpacing: 20 });
}

/* ------------------------------------------------------------------ */
/* Slide 8 - Class diagrams                                            */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Design Models  |  OO", "Domain and Service Class Views");

  framedImage(s, {
    path: diagram("07_domain_class.png"),
    pw: 1625, ph: 1980,
    x: 0.45, y: 1.62, w: 5.9, h: 5.3, pad: 0.08,
  });
  framedImage(s, {
    path: diagram("08_service_class.png"),
    pw: 2695, ph: 1080,
    x: 6.55, y: 1.62, w: 6.3, h: 3.2, pad: 0.08,
  });

  card(s, { x: 6.55, y: 5.0, w: 6.3, h: 1.92 });
  s.addText("Interpretation", { x: 6.8, y: 5.12, w: 5.8, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: INK });
  s.addText(bullets([
    "Domain view: Prisma entities and stored multiplicities (User as tenant root).",
    "Service view: TypeScript modules as stereotypes — not every op is a class method.",
    "Trivial login/logout/profile flows omitted per SDS guidelines.",
  ], 12), { x: 6.8, y: 5.48, w: 5.85, h: 1.3, ...LIST, lineSpacing: 18 });
}

/* ------------------------------------------------------------------ */
/* Slide 9 - Sequence diagrams                                         */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Design Models  |  OO", "Sequence Diagrams: Core Workflows");

  const seqs = [
    ["09_sequence_ads.png", 3588, 2688, "Ad generation"],
    ["10_sequence_campaign.png", 3000, 2138, "Campaign deploy"],
    ["11_sequence_whatsapp.png", 3000, 2825, "WhatsApp nurture"],
  ];
  seqs.forEach(([name, pw, ph, label], i) => {
    const x = 0.4 + i * 4.25;
    framedImage(s, { path: diagram(name), pw, ph, x, y: 1.62, w: 4.1, h: 4.55, pad: 0.06 });
    tag(s, { x: x + 0.7, y: 6.3, w: 2.7, h: 0.36, label, orange: i === 1, size: 12 });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 10 - Activity diagrams                                        */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Design Models  |  OO", "Activity Diagrams: Critical Processes");

  const acts = [
    ["03_activity_ads.png", 1268, 3163, "Ad generation"],
    ["04_activity_campaign.png", 1493, 2785, "Campaign flow"],
    ["05_activity_whatsapp.png", 2320, 3988, "WhatsApp engine"],
  ];
  acts.forEach(([name, pw, ph, label], i) => {
    const x = 0.4 + i * 4.25;
    framedImage(s, { path: diagram(name), pw, ph, x, y: 1.62, w: 4.1, h: 4.55, pad: 0.06 });
    tag(s, { x: x + 0.7, y: 6.3, w: 2.7, h: 0.36, label, orange: i === 1, size: 12 });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 11 - DFDs                                                     */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Design Models  |  Procedural", "Data-Flow Diagrams (Levels 0–2)");

  framedImage(s, {
    path: diagram("15_dfd_context.png"),
    pw: 2460, ph: 1158,
    x: 0.45, y: 1.58, w: 12.4, h: 1.9, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("16_dfd_level1.png"),
    pw: 2250, ph: 2575,
    x: 0.45, y: 3.6, w: 6.1, h: 3.25, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("17_dfd_level2.png"),
    pw: 2250, ph: 2575,
    x: 6.75, y: 3.6, w: 6.1, h: 3.25, pad: 0.06,
  });
}

/* ------------------------------------------------------------------ */
/* Slide 12 - State diagrams                                           */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Design Models  |  State", "State Transition Diagrams");

  framedImage(s, {
    path: diagram("12_state_campaign.png"),
    pw: 2340, ph: 958,
    x: 0.45, y: 1.58, w: 12.4, h: 2.0, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("13_state_conversation.png"),
    pw: 1838, ph: 448,
    x: 0.45, y: 3.7, w: 6.1, h: 1.4, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("14_state_nurture_job.png"),
    pw: 1868, ph: 843,
    x: 6.75, y: 3.7, w: 6.1, h: 2.2, pad: 0.06,
  });

  card(s, { x: 0.45, y: 5.25, w: 6.1, h: 1.65 });
  s.addText("State models", { x: 0.7, y: 5.4, w: 5.6, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: INK });
  s.addText(bullets([
    "Campaign: draft through sync and control states.",
    "Conversation: AI mode, takeover and ready markers.",
    "NurtureJob: due, held, sent, failed lifecycle.",
  ], 12.5), { x: 0.7, y: 5.8, w: 5.6, h: 1.0, ...LIST, lineSpacing: 18 });
}

/* ------------------------------------------------------------------ */
/* Slide 13 - Data Design / ERD                                        */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Data Design", "Entity Relationships (Accounts & Campaigns)");

  framedImage(s, {
    path: diagram("18_er_accounts.png"),
    pw: 1570, ph: 1518,
    x: 0.45, y: 1.62, w: 5.5, h: 5.3, pad: 0.08,
  });
  framedImage(s, {
    path: diagram("19_er_campaigns.png"),
    pw: 2928, ph: 1105,
    x: 6.15, y: 1.62, w: 6.7, h: 2.55, pad: 0.08,
  });

  card(s, { x: 6.15, y: 4.35, w: 6.7, h: 2.57 });
  s.addText("How major entities relate", { x: 6.4, y: 4.5, w: 6.2, h: 0.36, fontFace: FONT, fontSize: 15, bold: true, color: INK });
  s.addText(bullets([
    "User is the tenant root; BusinessProfile and Subscription are 1:1 by userId.",
    "AdCreative and Campaign belong to the owner; media links are optional.",
    "cuid PKs, DateTime audits; JSON fields for targeting, research and embeddings.",
    "No Pinecone — vectors stored as JSON text and scored in application code.",
  ], 13), { x: 6.4, y: 4.95, w: 6.2, h: 1.8, ...LIST, lineSpacing: 20 });
}

/* ------------------------------------------------------------------ */
/* Slide 14 - Data Design: nurturing & research                        */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Data Design", "Research, Nurturing and Auxiliary Stores");

  framedImage(s, {
    path: diagram("20_er_research.png"),
    pw: 2413, ph: 945,
    x: 0.45, y: 1.62, w: 6.1, h: 2.35, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("21_er_nurturing.png"),
    pw: 3358, ph: 713,
    x: 6.75, y: 1.62, w: 6.1, h: 2.35, pad: 0.06,
  });
  framedImage(s, {
    path: diagram("22_er_auxiliary.png"),
    pw: 803, ph: 1395,
    x: 0.45, y: 4.15, w: 3.6, h: 2.75, pad: 0.06,
  });

  card(s, { x: 4.25, y: 4.15, w: 8.6, h: 2.75 });
  s.addText("Processing notes", { x: 4.5, y: 4.3, w: 8.1, h: 0.36, fontFace: FONT, fontSize: 15, bold: true, color: INK });
  s.addText(bullets([
    "Lead may exist without a Campaign (WhatsApp inbound); at most one conversation per lead.",
    "Messages and NurtureJobs hang off the conversation; eventKey uniqueness reduces duplicates.",
    "Media bytes live in uploads/S3; MediaAsset stores key, URL and dimensions.",
    "Tenant isolation is enforced in queries — SQLite has no native RBAC.",
    "Auxiliary: ContactEnquiry, DiagnosticResult, PasswordResetToken, ReferralCampaign.",
  ], 13), { x: 4.5, y: 4.75, w: 8.15, h: 2.0, ...LIST, lineSpacing: 19 });
}

/* ------------------------------------------------------------------ */
/* Slide 15 - Implementation Progress 30%                              */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Implementation 30%", "Modules Completed vs Remaining");

  const head = ["Module", "Name", "Status", "In 30% slice?"];
  const rows = [
    ["M10", "Authentication & Users", "Partial / mock-hybrid", "Yes"],
    ["M01", "Business Onboarding", "Partial / mock-hybrid", "Yes"],
    ["M02", "AI Ad Generation", "Partial / mock-hybrid", "Yes"],
    ["M06", "WhatsApp Nurturing", "Partial / mock-hybrid", "Yes"],
    ["M03", "Media Studio", "Scaffold present", "No"],
    ["M04", "Meta Campaigns", "Mock adapter path", "No"],
    ["M05", "Lead Management", "Schema / UI paths", "No"],
    ["M07", "Subscription & Billing", "Mock Stripe", "No"],
    ["M08", "Admin Dashboard", "Basic ops views", "No"],
    ["M09", "Marketing Website", "Public pages live", "No"],
  ];
  const tableRows = [
    head.map((h) => ({ text: h, options: { fill: TEAL_DARK, color: WHITE, bold: true, fontSize: 13, valign: "middle" } })),
    ...rows.map((r, i) =>
      r.map((cell, c) => ({
        text: cell,
        options: {
          fill: i < 4 ? (i % 2 === 0 ? MINT : WHITE) : (i % 2 === 0 ? "EEF4F3" : WHITE),
          color: c === 3 && cell === "Yes" ? TEAL_DEEP : c === 0 ? INK : MUTED,
          bold: c === 0 || (c === 3 && cell === "Yes"),
          fontSize: 12,
          valign: "middle",
        },
      })),
    ),
  ];
  s.addTable(tableRows, {
    x: 0.55, y: 1.68, w: 12.2, colW: [1.2, 3.6, 4.4, 3.0], rowH: 0.45,
    border: { type: "solid", color: LINE, pt: 1 }, fontFace: FONT, margin: 0.06,
  });
}

/* ------------------------------------------------------------------ */
/* Slide 16 - FR coverage map                                          */
/* ------------------------------------------------------------------ */
{
  const s = contentSlide("Implementation 30%", "Functional Requirements Coverage");

  const groups = [
    ["M10 Auth", TEAL, [
      ["FR-074", "Partial"],
      ["FR-075", "Done"],
      ["FR-076", "Partial"],
      ["FR-077", "Partial"],
      ["FR-079", "In code"],
      ["FR-080", "Partial"],
    ]],
    ["M01 Onboarding", ORANGE, [
      ["FR-001", "Partial"],
      ["FR-002", "In code"],
      ["FR-004", "In code"],
      ["FR-005", "In code"],
      ["FR-006", "In code"],
      ["FR-087", "Partial"],
    ]],
    ["M02 Ads", TEAL, [
      ["FR-008", "Partial"],
      ["FR-011", "Partial"],
      ["FR-013", "Partial"],
      ["FR-014", "Deviation"],
      ["FR-015", "Partial"],
      ["FR-082", "Not done"],
    ]],
    ["M06 WhatsApp", ORANGE, [
      ["FR-044", "Partial"],
      ["FR-046", "Partial"],
      ["FR-049", "Partial"],
      ["FR-052", "Partial"],
      ["FR-084", "Partial"],
      ["FR-085", "Partial"],
    ]],
  ];
  groups.forEach(([title, accent, items], i) => {
    const x = 0.55 + i * 3.15;
    card(s, { x, y: 1.72, w: 3.0, h: 4.95 });
    s.addShape(pptx.ShapeType.rect, { x, y: 1.72, w: 3.0, h: 0.09, fill: { color: accent }, line: NO_LINE() });
    s.addText(title, { x: x + 0.15, y: 1.95, w: 2.7, h: 0.4, fontFace: FONT, fontSize: 15, bold: true, color: INK, align: "center" });
    items.forEach(([id, st], j) => {
      const y = 2.5 + j * 0.62;
      tag(s, { x: x + 0.2, y: y + 0.08, w: 1.05, h: 0.34, label: id, orange: accent === ORANGE, size: 10.5 });
      s.addText(st, { x: x + 1.35, y, w: 1.45, h: 0.5, fontFace: FONT, fontSize: 12, color: MUTED, valign: "middle" });
    });
  });
}

/* ------------------------------------------------------------------ */
/* Slide 17 - Thank You                                                */
/* ------------------------------------------------------------------ */
{
  const s = pptx.addSlide();
  s.background = { color: TEAL_DARK };
  s.addShape(pptx.ShapeType.ellipse, { x: -2.0, y: H - 3.2, w: 6.0, h: 6.0, fill: { color: TEAL_DEEP }, line: NO_LINE() });
  s.addShape(pptx.ShapeType.ellipse, { x: W - 3.4, y: -2.2, w: 6.0, h: 6.0, fill: { color: TEAL_DEEP }, line: NO_LINE() });
  s.addShape(pptx.ShapeType.rect, { x: 0, y: H - 0.18, w: W, h: 0.18, fill: { color: ORANGE }, line: NO_LINE() });

  logoMark(s, W / 2 - 0.5, 1.95, 1.0);
  s.addText("Thank You", { x: 0, y: 3.15, w: W, h: 1.0, fontFace: FONT, fontSize: 52, bold: true, color: WHITE, align: "center" });
  s.addShape(pptx.ShapeType.rect, { x: W / 2 - 0.8, y: 4.18, w: 1.6, h: 0.08, fill: { color: ORANGE }, line: NO_LINE() });
  s.addText("Questions & Discussion", { x: 0, y: 4.4, w: W, h: 0.44, fontFace: FONT, fontSize: 18, color: "C3E6E1", align: "center" });
  s.addText("Majid Farooq Qureshi (FA23-BCS-045)     |     Habib Ur Rehman (FA23-BCS-116)\nSupervisor: Ms. Saadia Maqbool     |     COMSATS University Islamabad", {
    x: 0, y: 5.45, w: W, h: 0.9, fontFace: FONT, fontSize: 14, color: "8FC9C2", align: "center", lineSpacing: 24,
  });
}

const out = process.env.DECK_OUT || join(ROOT, "Campaignly.AI - SDS Presentation.pptx");
await pptx.writeFile({ fileName: out });
console.log("Written:", out);
console.log("Slides (content + title/thanks):", slideNo + 2);
