import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
    })
);

const apiKey = env.RESEND_API_KEY;
const from = env.EMAIL_FROM;
const to = process.argv[2] || "delivered@resend.dev";

console.log("from:", from);
console.log("to:", to);
console.log("key prefix:", apiKey?.slice(0, 6) + "…");

const res = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from,
    to: [to],
    subject: "Campaignly.AI Resend smoke test",
    text: "Resend is working for Campaignly password-reset. This is a smoke test.",
    html: "<p>Resend is working for Campaignly password-reset. This is a smoke test.</p>",
  }),
});

const body = await res.text();
console.log("status:", res.status);
console.log("body:", body.slice(0, 800));
process.exit(res.ok ? 0 : 1);
