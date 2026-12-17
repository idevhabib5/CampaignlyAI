# Campaignly Budget Planner — production brief and cost model

**Status:** proposal for product and commercial review  
**Prepared:** 16 December 2026  
**Purpose:** agree what the Budget Planner does and understand production costs before setting package prices.

## 1. Product purpose

The Budget Planner helps a business decide how much to spend, where to allocate it, and what results may be possible before creating or changing a live campaign. It connects planning to Campaignly's existing Meta campaign workflow, which already captures daily or lifetime campaign budgets. The planner is decision support: the business owner approves every plan and campaign action.

The planner does not charge the business's ad account or guarantee performance. Meta media spend is paid by the business directly to Meta and is separate from Campaignly subscription and operating costs.

## 2. What the system does

1. **Collect a planning brief.** Ask for business/location, currency, total budget or target outcome, planning period, campaign objective, preferred channels, and any limits (minimum/maximum daily spend, dates, or audience constraints). Allow a user to enter a target number of leads/sales and an acceptable cost per result.
2. **Establish the forecast basis.** Use the user's own recent campaign results when available. Otherwise ask for editable assumptions such as CPM, click-through rate, conversion rate, and cost per lead. Clearly label defaults and imported data, show the date range and source, and let the user edit assumptions.
3. **Build an allocation.** Suggest a split across selected campaigns/channels and time periods. Keep the arithmetic explainable: budget × allocation share, then spend assumptions → estimated impressions/clicks/conversions. Show daily and total amounts, percentages, unallocated budget, and any constraints or rounding adjustments.
4. **Compare scenarios.** Save a conservative, expected, and optimistic view, or let the user duplicate and edit a plan. Show ranges and assumptions rather than a single promised result. Let the user compare allocation changes side by side.
5. **Explain recommendations.** Give concise reasons tied to inputs/history (for example, a campaign's observed cost per lead). AI can summarize the plan, but calculations and guardrails remain deterministic. Generated explanations must not invent performance data.
6. **Review, save, and share.** Save named plans and revisions per business workspace. Provide an exportable summary (initial release: print/PDF or CSV) including assumptions, dates, currency, budget split, forecast range, and disclaimer.
7. **Hand off to campaign setup.** Convert selected plan lines into Campaignly campaign drafts with objective, daily/lifetime budget, dates, and linked creative where chosen. Require review and explicit confirmation before any Meta publish/update. Preserve the plan and its original assumptions after handoff.
8. **Track planned versus actual.** When live Meta Insights is connected, show synced spend and results beside the plan. Show last-sync time and missing metrics; never present unavailable values as zero. A user can manually enter actuals when no integration is connected.

## 3. User experience and decisions

Suggested path: **Set goal → Enter budget and dates → Review assumptions → Compare allocations → Save plan → Create campaign drafts → Approve and publish in campaign workflow → Review actuals.**

The plan view should make these answers easy to see:

- How much will I spend per day and over the full period?
- How is spend divided, and why?
- What results might I get under each scenario, and what assumptions drive them?
- What changes if I move budget from one campaign to another?
- Which values are imported, user supplied, or estimated?
- Has this plan been turned into drafts, and what is the live campaign status?

Forecasts should show uncertainty and date/source. Historical performance is not a promise of future results. Include a clear statement that Meta auction results, audience, creative, seasonality, and policy review affect actual delivery.

## 4. Production scope

### First production release (recommended)

- One business workspace and role/ownership checks consistent with Campaignly's existing tenant model.
- Configurable currency, objective, budget period, dates, campaign lines, allocation percentages, and user-editable forecast assumptions.
- Rule-based calculator with scenario ranges, validation, save/edit/duplicate/archive, revision history, and CSV/print export.
- Optional use of the workspace's connected Meta campaign history; show source and sync recency.
- Handoff to existing campaign draft flow. Publishing remains in the existing final confirmation workflow.
- Planned-versus-actual view with manual actuals and Meta sync where the integration is authorized and available.
- Audit events for plan edits, exports, and campaign handoff; access control and rate limits on APIs.
- Admin usage/health counters and basic error reporting.

### Later enhancements

Multi-channel spend optimization, seasonality/attribution modeling, automatic pacing and alerts, collaborative approvals, recurring budgets, client/agency portfolio rollups, invoice or fee modeling, and forecast calibration from a larger anonymized dataset. These need separate requirements and cost estimates.

## 5. Data and implementation outline

Add persisted records for a **BudgetPlan**, immutable **BudgetPlanRevision** snapshots, **BudgetPlanLine** allocation inputs, forecast assumptions/results, and optional **BudgetActualSnapshot** imports. Every record is scoped to the owning business/workspace and stores currency, time window, source, model/rule version, and created/updated timestamps. Store the original plan revision when creating campaign drafts so later edits cannot silently rewrite the handoff record.

The current codebase is Next.js + TypeScript + Prisma. Its checked-in Prisma schema describes SQLite for the demo; the project notes a PostgreSQL connection for deployed use. Existing campaign records already support daily and lifetime budgets. Production rollout therefore needs a durable managed PostgreSQL database, migrations, backups, tenant-ownership checks, production secrets, and monitoring. The current mocked Meta OAuth and demo database setup are not production-ready by themselves.

Core allocation and forecast math should be deterministic and independently explainable. An LLM may produce a plain-language summary only; it should not decide totals, silently change a budget, or claim guaranteed outcomes. This keeps inference spend small and gives a graceful no-AI mode.

## 6. Initial delivery effort (one-time build)

Planning estimate for the first production release above: **100–160 engineering hours** (about 3–5 full-time weeks), plus product review and user acceptance. This is a scope estimate, not a fixed bid. It includes UI, schema/API, calculator/scenarios, saved plans, campaign handoff, basic actuals integration, access control, deployment configuration, and release hardening. It excludes major changes to Meta app review/OAuth, legal review, multi-channel connectors, and ongoing support.

Convert effort to a one-time implementation price using the delivery team's loaded hourly rate: **100–160 × hourly rate**. No labor rate was supplied, so the document does not invent a development fee.

## 7. Production operating cost estimate

Indicative small-production baseline in USD per month for the **shared Campaignly application**, not a per-customer charge. The low scenario assumes modest traffic, one app team seat, a small PostgreSQL database, limited media, and rule-based forecasts. Actual bills depend on region, traffic, retention, support level, taxes, and provider usage.

| Cost item | Planning allowance / month | Notes |
|---|---:|---|
| Web hosting / deployment | $20–$60 | Vercel Pro currently starts at $20/month and includes $20 usage credit; add usage above included credit. |
| Managed PostgreSQL + backups | $20–$60 | Budget allowance for a small always-available production database and backup/retention. Provider/compute choice changes this substantially. |
| Object storage / media | $1–$15 | Low-volume S3 allowance; billed by storage, requests, retrieval, and transfer. Higher video volume can raise this quickly. |
| Monitoring / error reporting | $0–$30 | Basic free tier to small paid plan; production alerting and retention requirements affect price. |
| Domain / DNS | $1–$3 | Approximate monthly equivalent; annual domain cost and TLD vary. |
| Budget Planner AI summaries | $0–$20 | Optional; calculations do not require AI. Token-based rates and use limits apply. |
| **Estimated shared baseline** | **$42–$188/month** | Planning range, before tax and overages. Set alerts and monthly caps before launch. |

The hosting allowance references Vercel's current $20/month Pro entry price and included usage credit ([Vercel pricing](https://vercel.com/pricing)). Database, storage, monitoring, and domain numbers are budget placeholders pending selection of provider, region, and service level. Amazon describes S3 as usage-priced across storage, requests, retrieval, and transfer, so the media line is deliberately usage-based ([Amazon S3 pricing](https://aws.amazon.com/s3/pricing/)). Google lists Gemini API token rates by model; the optional AI line should be recalculated against the selected model and measured prompt/output sizes ([Gemini API pricing](https://cloud.google.com/model-garden/pricing)).

### Important cost exclusions

- **Meta ad spend:** paid by the customer to Meta; it is not included in Campaignly's infrastructure cost or subscription.
- WhatsApp conversation/template charges, SMS/email delivery, payment processing fees, paid support, and tax.
- Heavy video processing/egress, high availability/multi-region, enterprise security/SLA, and data warehousing.
- Development labor and ongoing maintenance/support. The build estimate above is labor hours only.

For package pricing, allocate the shared baseline across paying customers, then add each plan's measured variable usage (AI calls, media storage/egress, support, and payment fees). Avoid treating the entire shared baseline as the cost of one customer.

## 8. Cost controls and production checks

- Keep deterministic forecasts as the default; gate AI summaries by plan limits and request quotas.
- Record AI token usage, database/storage usage, exports, and Meta syncs by workspace for later unit economics.
- Add configurable monthly spend alerts and provider-side budget alerts. Do not rely on UI caps alone.
- Paginate plan history and cap exported rows; use background processing only if export/forecast workloads need it.
- Enforce ownership on every plan, revision, line, and actuals API; validate money in integer minor units and preserve currency codes.
- Back up the database, test restore, keep secrets out of source control, and monitor failed Meta syncs and forecast errors.
- Keep forecasts clearly labeled as estimates and avoid implying a guaranteed outcome or financial return.

## 9. Inputs needed before package pricing

After reviewing this scope, provide:

1. Target profit margin (and whether you mean gross margin or markup).
2. Expected paying-customer count for the first 6–12 months.
3. Market/currency and whether packages are monthly, annual, or both.
4. Usage limits you want per package (plans, campaigns, AI summaries, storage, seats, support).
5. Whether Meta ad spend is always customer-paid directly, as assumed here.

Then package prices can be built from a per-customer cost model plus the selected margin and usage caps.
