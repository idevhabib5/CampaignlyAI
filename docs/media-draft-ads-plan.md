# Media editing and Draft Ads

Help Campaignly users turn website photos into a complete ad they can see, refine, and save with confidence. The central change is a clear path from imported media to an edited photo preview and a separate Draft Ads screen, before campaign setup.

# Delivery status · 16 December 2026

The first implementation covers a single photo and square feed. These scope choices follow the reported task and still need validation with users. The sections below retain the broader design proposals.

| Phase | Implemented | Release check |
| --- | --- | --- |
| 1 · Find the next action | Media highlights imported photos, including duplicates, and offers Create an ad on each photo. | Try a mixed import with one failure. Check keyboard focus and retry. |
| 2 · Prepare a suggestion | One question, service shortcuts, template copy, suggested CTA, centre crop and optional accent. | Confirm users can tell what will be promoted. Test long service names. |
| 3 · Edit visually | Live positioning, whole-photo fit, comparison, reset, editable text and CTA. | Compare the real export and screen at phone and desktop sizes. |
| 4 · Save and return | Same-tab recovery where browser storage is available. Explicit save creates an immutable creative and JPEG with a versioned recipe. | Reload after saving, duplicate and test another account. |
| 5 · Review and reuse | Draft Ads shows saved versions with simulated Facebook and Instagram feeds. Campaign setup receives the selected IDs. | Save two campaign drafts from different revisions and verify the earlier campaign retains its photo and copy. Do not publish during testing. |
| 6 · Validate and expand | Automated checks cover image rendering, imports, persistence, conflict handling and campaign media rules. | Run the user study below before extending to carousels and new video tools. |

The current implementation reuses AdCreative and MediaAsset. It needs no new schema. Template suggestions do not inspect image content. Automatic logo placement, custom landing destinations, background preparation, cross-device recovery of unsaved edits and Stories/Reels previews remain future work. The existing video tools remain available.

# The user problem

The user imported media from a business website and then did not know what to do next or how to preview an edited photo. They explicitly want a separate screen where the complete draft ad can be viewed as an audience would encounter it.

This is direct evidence from one user. It establishes the import-to-preview problem; it does not establish that every user wants automatic editing, a timeline editor, or conversational AI controls.

# Agreed scope

- Give users a clear next step after importing website media.

- Make the edited photo visible and easy to review.

- Provide a separate Draft Ads screen with complete audience-style ad previews. Saved ads are reusable across campaigns; saving a draft does not create a campaign.

- After “Create an ad”, ask “What would you like to promote?” Then prepare an editable suggestion with the photo, brand styling, copy and call to action together. Preserve the original.

- Keep the teal theme and make the flow responsive.

- Plan the work around actual user tasks and test whether the revised flow is easier.

The remaining sections propose how to meet these requirements. Proposed details are open to revision; implementation has not begun for this media plan.

# What the screens do today

| Screen or transition | Observed behavior | Consequence for this task |
| --- | --- | --- |
| Website import | Reports imported, duplicate, and failed counts, then refreshes the library. The callback does not carry newly imported asset IDs into the next step. | The user must find the photos again and decide which tool to use. |
| Media library | Provides upload, website import, render activity, a file grid, and a separate Actions panel. | The page lists capabilities but does not guide the user toward a finished ad. |
| Photo editing | Uses crop x, y, width, and height values between 0 and 1. The displayed image uses the saved asset URL rather than a live crop result. | Users must predict the outcome of numeric controls. |
| After an edit | Selects the newly created asset, closes the editor, and reloads the library. The large standalone preview is video-only. | The edited photo can be hard to find and inspect at a useful size. |
| Video planning | Supports storyboard generation, templates, scene controls, saved revisions, and rendering. | Useful capabilities exist, but the scene controls introduce many decisions. |
| Ad copy | Stores text variations separately from media. The current ads redesign remains unfinished. | A saved text variation is not yet a complete visual advertisement. |
| Campaign setup | Combines media, headline, copy, and CTA in a generic placement preview beside campaign settings. | Reviewing a creative requires entering a delivery workflow too early. |
| Saved campaign | Holds references to editable ad copy and media. | Shared copy can change the preview of an existing draft unless version rules are added. |

Evidence: `src/app/dashboard/media/website-import.tsx:61`; `src/app/dashboard/media/page.tsx:206, 227, 291, 293, 547, 568`; `src/app/dashboard/campaigns/campaigns-client.tsx:160, 684`; `prisma/schema.prisma:307`.

The screenshot and source code were inspected. The available live browser session was at sign-in, so an authenticated walkthrough of all screens remains to be completed. A render shown at 0% alone does not prove that the worker is stalled.

# Proposed journey

**Import photos → Choose a photo → Choose what to promote → Prepare and preview → Save to Draft Ads → Review the complete ad → Set up a campaign**

The same selected photo, edited version, ad copy, and draft identity should travel through this journey. The user should not have to find or reselect them on another screen.

| Step | User question | Primary action | Visible result |
| --- | --- | --- | --- |
| Import complete | What do I do with these photos? | Create an ad | Imported photos remain selected and available. |
| Choose media | Which photo will my ad use? | Use this photo | A large preview identifies the selected original. |
| Promotion | What would you like to promote? | Prepare preview | The chosen photo stays visible alongside the answer. |
| Prepare ad | What will the changes look like? | Save to Draft Ads | Edited photo and ad copy appear together; saving is explicit. |
| Draft Ads | How will the complete ad look? | Review ad | A saved, audience-style preview opens with its latest saved version. |
| Review | Is this the version I want to use? | Continue to campaign | The reviewed version carries into campaign setup. |
| Campaign setup | Who sees it and what will it cost? | Existing review and submission flow | Budget, audience, scheduling, and publishing stay here. |

## 1. Media library and import completion

Keep Media as the place to find and manage source files. Make recent imports prominent, show the imported thumbnails, and offer **Create an ad** as the next action. Keep **Keep browsing** as a secondary action.

Preserve successful imports if some files fail. Show which failed and allow retrying only those files. Reuse duplicates and include them in the result summary rather than treating them as new imports.

When several files are imported, the first proposal is to ask the user to choose one photo for a single-image ad. Do not silently generate one ad per file or interpret the selection as a carousel. Multi-image behavior remains a scope decision.

Move storage paths, AI provider names, and FFmpeg diagnostics out of the ordinary creation flow. Keep useful readiness messages such as “Video processing is unavailable” near the action they affect.

## 2. Prepare ad with a visible preview

Open the prepared ad in a review workspace that keeps the edited image and complete ad preview visible. On desktop, place simple editing controls beside the preview. On mobile, show the preview first and place editing controls in a clearly labeled panel below it.

Proposed controls are **Fit photo**, **Crop**, **Brand styling**, **Ad copy**, and **Call to action**. Keep advanced settings collapsed. Use placement names with visual examples instead of asking users to understand crop ratios.

Cropping should use a visible crop frame, repositioning, zoom, and keyboard alternatives. Show the intended crop immediately. For processing that requires a server request, show a labeled processing state and then the actual processed image; do not imply that an approximation is the finished output.

Provide **Compare with original**, **Reset changes**, and an explicit save state. Saving a new version must not make the preview disappear. Offer **Save to Draft Ads** after the image and copy are ready.

**One question before generation.** Keep the selected photo in view. Offer saved services as shortcuts, a short text field for a specific offer and a general business option. For example, selecting “Personal training” could produce “Explore personal training at O2 Performance” with “Learn more” if a relevant destination exists. Never infer a free trial from a gym photo. Allow changing the answer in review without losing manual edits.

**Current technical limits.** The image service uses a centre crop and fixed logo placement. The ad generator uses business information without seeing the photo. A crop can cut off a face and copy can describe a different service. Show the full photo beside the suggestion on demand, provide a one-click fit option and let users replace the photo without retyping their answer.

**Preparation and recovery.** Persist a recoverable working version before generation. Save to Draft Ads explicitly adds it to the reusable library. Deduplicate repeated requests and ignore late results for superseded edits. If copy fails, keep the edited photo and offer Retry copy or Write my own. If the logo fails, show Logo unavailable and allow continuing without it. Keep failures on the preparation job so the imported photo remains usable. Never present demo copy as a successful generation.

Source references include `src/lib/services/media/image.ts`, `src/lib/services/ads/generate.ts` and `src/app/api/media/route.ts`.

## 3. Separate Draft Ads screen

Add **Draft Ads** as a clear destination. Each item represents a complete creative combination: selected media version, ad copy, headline, CTA, destination, and chosen placement.

Proposed draft cards show the ad thumbnail, a human-readable name, last saved time, and a useful state: **Needs content**, **Processing**, **Ready to review**, or **Reviewed**. “Reviewed” records the user's review of that saved version; it does not claim platform approval.

Provide **Open preview**, **Edit**, and **Duplicate**. Keep delete secondary with confirmation. Search and filters should help users find drafts as their library grows. Reopening a draft must restore the saved combination.

Changing media or copy after review should mark that version as needing review again. This prevents a reviewed badge from applying to content the user has never seen.

## 4. Audience-style ad preview

Show the business identity, a sponsored label, ad text, actual edited media, headline, destination, and CTA together. Offer platform and placement views only where the implementation can render and validate them.

Treat Facebook feed, Instagram feed, and Stories/Reels as proposed views to confirm. A photo-only preview and a complete ad preview must have distinct labels. Do not invent likes, comments, reach, or engagement results.

Allow the user to expand truncated copy and inspect the selected format. Include an unobtrusive note that this is an illustrative preview and platform rendering may vary. Exact platform behavior requires validation before implementation.

Use the saved media output and saved copy version for the preview. The same version must pass into campaign setup. Show video processing separately from a finished playable export.

## 5. Campaign handoff

**Continue to campaign** should carry the reviewed creative forward without publishing it. Campaign setup then handles budget, audience, schedule, ad account, and final submission.

Keep the draft's original media and editable history available. Later creative edits must not silently change an already reviewed or submitted campaign.

A saved ad remains reusable in Draft Ads. Creating a campaign is a separate step, and the same saved ad can be selected for more than one campaign.

# Proposed screen sketch

This sketch illustrates hierarchy and the next action; dimensions and visual details are not requirements.

```text
MEDIA                         PREPARE AD                    DRAFT ADS
Recent imports                Back to Media                 Your saved ads
[photo] [photo] [photo]        Draft name · Unsaved changes  [ad preview] [ad preview]

Choose a photo                [Large complete ad preview]  Open preview
[Create an ad]                [Original / Edited]           Edit · Duplicate

                              Photo · Copy · CTA            REVIEW AD
                              Fit · Crop · Brand styling    [Audience-style preview]
                              Reset changes                 Placement selector
                              [Save to Draft Ads]           [Continue to campaign]
```

Between Media and Prepare ad, show the selected thumbnail, the promotion question and **Prepare preview**. On mobile keep the image visible above the active controls and provide a full-screen audience preview.

# Persistence and version decisions

**Decision: reusable ad drafts.** Keep saved ads in Draft Ads independently of campaign budget and delivery settings. Users can prepare and review a creative, then reuse it across multiple campaigns. Saving an ad does not create a campaign.

A draft would own its selected media version, copy snapshot, CTA, destination, placement, revision, and review state. Transformations already preserve originals through media parent relationships; reuse that lineage for before/after and restoration.

Promoting a reviewed draft to a campaign should pin that revision. Editing the draft later creates a new revision rather than changing a campaign's approved input. Use revision checks to prevent one open tab from silently overwriting another.

# Reliability and accessibility requirements proposed for implementation

- Preserve the selected asset and draft across navigation and reload. Warn about unsaved work; never show “Saved” before storage confirms success.

- Keep the last good preview visible during failed processing. Preserve user edits and offer retry without creating duplicate drafts or variants.

- Keep original media immutable. Prevent deleting media that a draft or campaign still needs, or offer an explicit replacement flow.

- Show loading, empty, failed, and partial-success states separately. Provide actionable messages instead of raw provider errors.

- Keep media and draft access scoped to the owning business. Verify ownership again when saving edits and creating a campaign.

- Make editing and review keyboard accessible. Label controls, announce status changes, preserve focus, and support zoom and narrow screens.

- Distinguish ad copy, subtitles, and text burned into a video. Existing caption fallback can generate promotional lines rather than a transcript; do not present those as accurate subtitles.

- Keep render progress understandable. Failed or unavailable workers need a useful recovery path; do not promise immediate video previews when an export is still processing.

# Implementation sequence proposed for review

| Phase | Deliverable | Evidence of completion |
| --- | --- | --- |
| 1. Validate the journey | Observe the current import-to-preview task and test a low-fidelity version of the proposed flow. | Users identify the next step and locate the edited image without coaching. |
| 2. Connect import to creation | Return imported asset IDs, retain selection, and add the next-step action. | A successful or partial import leads to the correct available photos. |
| 3. Establish draft storage | Implement the chosen draft model, ownership checks, revision handling, and create/update APIs. | Saving twice updates the intended draft; reload and concurrent edits behave predictably. |
| 4. Make photo editing visible | Add visual crop, processed-image preview, original comparison, and safe reset. | The preview matches the saved output; originals remain intact after edits and failures. |
| 5. Deliver Draft Ads | Add the library, saved states, reopening, duplication, and complete ad review. | The saved image, copy, CTA, destination, and placement return together. |
| 6. Connect campaigns | Pin the reviewed version and carry it into campaign setup. | No reselecting media or copy; later draft edits do not change the campaign input. |
| 7. Test and release | Run usability, responsive, keyboard, recovery, and cross-business access checks. | Agreed usability targets and regression checks pass before general release. |

Phases 3–6 will support reusable Draft Ads and a separate campaign handoff. The immediate user task is an imported photo; video creation remains part of the surrounding workflow, but the first release's video-editing depth is not yet agreed.

# User-centered validation

Use the user's existing task: import gym photos, choose one, choose personal training as the promotion, request a suggested ad, inspect the proposed image and copy, adjust the crop if needed, save a draft, leave the screen, reopen it, and review the complete ad. Test the current and proposed flows with the same task.

Record the first hesitation, wrong turns, requests for help, time to a usable preview, whether the edited version is identified correctly, and whether the user thinks the ad has already been published. Ask participants to explain the next step in their own words.

A proposed first round is 3–5 people who prepare ads without specialist editing experience, including the user who reported the problem. This is a formative test, not proof of broad usability.

Proposed acceptance targets are: at least 4 of 5 participants reach and reopen the correct draft without coaching; everyone can distinguish original from edited media and draft from published ad; the median task time improves against the observed baseline. Confirm targets and participant access before using them as release criteria.

# Open questions

- Which audience preview placements are essential for the first release?

- Should the first release include video editing and multi-image ads, or focus on the reported single-photo journey?

- Which users can take part in validation, and what success targets should govern release?

# Related work

Ads links to Draft Ads. Live provider failures no longer silently substitute mock variations. Successful variations remain available if only some strategies fail. Live provider testing and authenticated end-to-end checks are pending.

Implementation authorized in phases. Start with the reported single-photo task and square feed previews. First preserve imported selections and ask one promotion question. Next save immutable revisions and render a branded photo. Then connect the editable audience preview, library and campaign setup. Check errors, reload, access and responsive layouts before rollout. User testing is still required. Defer carousel and new video editing until those tasks are validated.
