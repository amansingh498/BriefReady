# BriefReady Features

## Built and tested

- **Single-screen 3-step flow (`1 Paste`, `2 Check`, `3 Send`)**: Large client message textarea with a 4,000-character cap, live character counter, disabled submit state when blank or loading, `"Try the example"` button loading a stored `"Saved example"` result, and an AI/privacy notice directly beside the input.
- **Browser PII masking**: Replaces detected email addresses and phone numbers with exact same-length placeholders before sending text to `/api/analyze`, preserving character indices 1:1.
- **Server-side Gemini extraction route (`/api/analyze`)**:
  - Input validation (`1–4,000` chars) and in-memory per-IP sliding-window rate limiting (`20 req / 60s`).
  - Untrusted client text wrapped in `<client_request>` tags with delimiter escaping and prompt-injection isolation instructions.
  - Structured JSON output (`{ items: [{ slot, quote }] }`) validated with Zod, 12s timeout, and 1 automatic retry using `GEMINI_MODEL=gemini-3.5-flash-lite`.
- **Strict verbatim quote verifier**: Matches quotes ignoring case and whitespace length only on Unicode word boundaries (including English, emoji, and Hindi Devanagari), keeping exact `[start, end]` offsets and discarding unverified or hallucinated quotes.
- **Deterministic status rules**:
  - Enclosing-sentence check for hedges (`maybe`, `might`, `not sure`) -> `Unclear`.
  - Enclosing-sentence check for negation (`don't`, `do not`, `no need`, `without`) -> `Unclear` with `"Possible exclusion: confirm"`.
  - Vague terms (`modern`, `simple`, `ASAP`, `quickly`, `soon`, `nice`, `professional`) -> `Unclear`.
  - Nine required core categories (`goal`, `pages`, `features`, `content`, `design`, `deadline`, `budget`, `responsibilities`, `definition_of_done`) automatically show `Missing` when empty; `constraints` is optional and never marked `Missing`. Confirmed `content` statements expressing ownership (e.g., `"We'll send the photos"`) also satisfy `responsibilities` (and asset-bearing `responsibilities` items satisfy `content`) while still asking follow-up questions for missing copywriting or approvals.
- **Template-only Brief & ranked Questions**:
  - Brief covers Deliverables, Features, Constraints & budget, Dates, and Responsibilities using verified quotes only; unconfirmed items read `"To be confirmed"`.
  - Client questions ranked by combined impact on scope, deadline, and price (top 5 shown by default with expand toggle).
- **Interactive inspection & editing**:
  - Sticky original request panel on desktop (collapsible on mobile) with automatic highlight + scroll-into-view when hovering, tapping, or focusing any checklist point.
  - Status summary count filters (`All`, `Confirmed`, `Unclear`, `Missing`).
  - Guided select-to-confirm (`"Select the words in the request that prove this"` with Cancel).
  - Inline edit, delete with `Undo`, and add point (`"Added by you, not from client"` when typed instead of quoted).
  - `Copy brief` and `Copy questions` buttons with `"Copied"` feedback and inline error handling.
- **Autosave & rules-only fallback**:
  - `try/catch`-wrapped `localStorage` autosave and in-page `"New request"` discard confirmation.
  - Automatic rules-only mode when `GEMINI_API_KEY` is missing, offline, or upstream fails (flags vague words, displays checklist, never auto-Confirms, keeps manual confirm and copy working).
- **Client reply merge**: Paste follow-up client replies (`Merge reply`), mask emails/phones in new input before sending, reject blank or duplicate replies, merge verified quotes into existing slots (`Missing`/`Unclear` -> `Confirmed`), display message provenance (`Original request`, `Reply 1`, ...), record a `Reply change history` log, and undo any merged reply.
- **Contradiction detector**: Detects conflicting dates, numeric counts/budgets, and competing or count-mismatched page lists within a message or across merged replies; marks conflicting items `Unclear`, displays both source quotes side by side with click-to-highlight, adds conflict resolution questions at highest priority, and clears conflicts when one side is removed.
- **Hinglish request support**: Supports Romanized Hindi mixed with English (`jaldi`, `jaldi se`, `turant`, `fatafat`, `accha sa`, `badhiya sa`, `shayad`, `confirm nahi`, `pata nahi`, `nahi`, `bina`, `zaroorat nahi`, `hum bhej denge`), preserves exact verbatim quoting, masks PII in Hinglish messages, and integrates with cross-slot Responsibilities and copywriting follow-up questions.
- **Live Vercel deployment & responsive browser verification**: Deployed at `https://briefready-phi-pearl.vercel.app` and verified in headless Playwright at `1440px` and `375px` with 0 horizontal overflow, 0 overlaps, and passing Golden test, Client reply merge, Contradiction detector, Hinglish flow, and 30-case synthetic eval.

## Partly built

- None.

## Not built

- **User accounts / database**: Excluded by specification (`localStorage` only).
- **Live user feedback collection**: User feedback was not collected.
