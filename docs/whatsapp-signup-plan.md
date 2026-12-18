# WhatsApp Embedded Signup Reliability

Make Campaignly’s existing Meta Embedded Signup flow reliably connect a business’s WhatsApp account, with a choice between standard Cloud API onboarding and WhatsApp Business App coexistence.

## In scope

- Audit the existing signup button, Meta SDK configuration, postMessage handling, code exchange, token storage, and WhatsApp connection setup.
- Correct any implementation gaps found in the audit and verify the browser-to-server connection path.
- Keep the authorization code exchange and app secret on the server; keep business access tokens encrypted in storage.
- Treat Meta app configuration, permissions, review, and provider eligibility as prerequisites that code changes alone cannot supply.

## Current implementation

- The settings and WhatsApp pages already render `WhatsAppEmbeddedSignupButton` when live mode and app/config credentials are set.
- The button initializes Facebook JS SDK and launches `FB.login` with `response_type: "code"` and `override_default_response_type: true`.
- It listens for `WA_EMBEDDED_SIGNUP`, sends the authorization code and returned account IDs to `/api/whatsapp/embedded-signup`, then the server exchanges the code, subscribes the WABA, performs phone registration when appropriate, and stores the encrypted token.
- The previous launch used `extras: { version: "v4" }`. Meta now documents v5 as the latest; v5 enables coexistence by default and allows the standard path to opt out through `features`.
- `.env.example` defaults to `USE_MOCK_WHATSAPP="true"`; live Embedded Signup requires setting it to false and configuring the Meta app ID, login configuration ID, app secret, and token encryption key.

## Agreed design

- Campaignly should support both standard Cloud API onboarding and WhatsApp Business App coexistence.
- The signup experience should let a business choose the path. On Embedded Signup v5, coexistence is enabled by default; standard onboarding opts out with `features: [{ name: "whatsapp_business_app_onboarding", enabled: false }]`.
- Implement v5 for both choices: enable the default coexistence path for Business App onboarding, and disable `whatsapp_business_app_onboarding` for standard Cloud API onboarding. Capture v5 session events and account IDs from `postMessage` before sending the code and IDs to the server.
- `.env.local` sets `NEXT_PUBLIC_WHATSAPP_CONFIG_ID` to `1157966077229541`.

## Implemented

- Added separate Cloud API and Business App buttons in the existing WhatsApp signup UI.
- Updated Facebook Login launch options to v5 and added the standard-flow opt-out.
- Updated session handling for v5 `messaging_account_ids`, completion/cancel/error events, and independent arrival timing of the login code and session event.
- Validated the completion type and selected mode on the server before continuing the existing code exchange and encrypted token storage.
- Skip phone registration when Meta reports that the number remains active in the WhatsApp Business app.
- TypeScript validation passes with `npx tsc --noEmit`.

## Remaining requirements

- A live Meta signup still depends on an eligible Meta app, a v5-compatible Login for Business configuration, app permissions, secrets, webhook setup, and test account; the code cannot confirm those dashboard settings. Full coexistence history and app-message echo synchronization is not implemented in Campaignly’s webhook pipeline yet, so that behavior must be added before promising a complete coexistence inbox.

## Research

- Meta lists Embedded Signup v5 as the latest version. v5 enables coexistence by default, supports opting out for standard Cloud API onboarding, and returns session logging events for both paths. See [Meta’s version guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/versions) and [v5 guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/version-5).
