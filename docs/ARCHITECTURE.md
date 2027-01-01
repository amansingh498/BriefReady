# Architecture

## Overview

BriefReady separates untrusted AI quote extraction from deterministic verification, scope status rules, and client-ready output generation. The model never assigns `Confirmed` status and never writes the brief or client questions.

```mermaid
flowchart LR
  U["1. User pastes message (max 4,000 chars)"] --> R["Browser PII Masker (same-length email/phone placeholders)"]
  R --> API["POST /api/analyze (Zod + IP rate limit + prompt isolation + timeout/retry)"]
  API -->|"Gemini structured JSON: items[{slot, quote}]"| V["Verbatim Verifier (case/space norm + word boundaries + offsets)"]
  API -->|"Missing key / error / offline"| RO["Rules-Only Fallback (scan vague words, never auto-Confirm)"]
  V --> S["Status Rules (hedges, negations, vague words, 9 core slots + constraints)"]
  RO --> S
  S --> UI["Checklist + Sticky Source Highlight + Manual Select-to-Confirm"]
  UI --> T["Template Brief ('To be confirmed') & Ranked Top-5 Questions"]
  M["Client Reply Merge (PII mask + dedupe + diff log + Undo)"] --> API
  M --> UI
  UI <--> LS["localStorage Autosave (try/catch)"]
```

## Core Modules

- [`src/lib/redact.ts`](../src/lib/redact.ts): Masks emails and phone numbers in the browser before network transmission using exact same-length placeholders (`[email***]`, `[phone***]`), keeping character indices aligned 1:1 with the displayed text.
- [`src/app/api/analyze/route.ts`](../src/app/api/analyze/route.ts): Validates request size (`1–4,000` chars), applies per-IP sliding-window rate limiting (`20 req / 60s`), wraps pasted text in `<client_request>` tags with delimiter escaping, requests structured JSON from `GEMINI_MODEL` (`gemini-3.5-flash-lite`) with a 12s `AbortController` timeout and 1 automatic retry, and validates model JSON with Zod before running verification and rules.
- [`src/lib/verifier.ts`](../src/lib/verifier.ts): Normalizes whitespace runs while mapping character offsets back to the exact original string, then checks Unicode code-point word boundaries (`[\p{L}\p{M}\p{N}_]`) so partial words (like `"bake"` inside `"bakery"`) are rejected while Hindi Devanagari and emoji around boundaries behave cleanly.
- [`src/lib/rules.ts`](../src/lib/rules.ts): Extracts the enclosing sentence around each verified span to detect English and Hinglish uncertainty (`maybe`, `might`, `not sure`, `shayad`, `confirm nahi`, `pata nahi`) and negation (`don't`, `do not`, `no need`, `without`, `nahi`, `bina`, `zaroorat nahi` -> `"Possible exclusion: confirm"`), checks vague terms (`modern`, `simple`, `ASAP`, `quickly`, `soon`, `nice`, `professional`, `jaldi`, `accha sa`, `turant`, `badhiya sa`), scans for uncaptured vague words, handles cross-slot `content`/`responsibilities` ownership, and fills empty core slots as `Missing` (keeping `constraints` optional).
- [`src/lib/merge.ts`](../src/lib/merge.ts): Merges verified reply items into existing checklist items, promotes `Unclear`/`Missing` slots when confirmed by a reply, appends extra items, tags `messageId`/`messageLabel`, prevents duplicate message submissions, and records reversible snapshots (`ReplyUndoSnapshot`) and `MergeChangeEntry` logs.
- [`src/lib/contradictions.ts`](../src/lib/contradictions.ts): Scans active quotes across messages for conflicting dates, numeric counts/budgets, and competing or count-mismatched page lists; downgrades both conflicting quotes to `Unclear` with side-by-side citations and reconciles cleanly when edited or deleted.
- [`src/lib/brief.ts`](../src/lib/brief.ts) & [`src/lib/questions.ts`](../src/lib/questions.ts): Pure deterministic template engines that format Confirmed quotes into Brief sections (defaulting unconfirmed sections to `"To be confirmed"`) and rank clarifying questions by `scopeImpact + deadlineImpact + priceImpact`.
- [`src/components/BriefReadyApp.tsx`](../src/components/BriefReadyApp.tsx) & [`src/components/OriginalRequestPanel.tsx`](../src/components/OriginalRequestPanel.tsx): Accessible React client UI enforcing `"No quote, no Confirmed"` on manual edits and providing guided selection-based confirmation.

## Key Architectural Decisions

1. **Model returns quotes only**: Constraining Gemini to `{ items: [{ slot, quote }] }` and running verification + rules deterministically prevents hallucinated requirements or softened uncertainties from ever appearing as `Confirmed`.
2. **`gemini-3.5-flash-lite` over `gemini-3.8-flash`**: Live benchmarking showed `gemini-3.8-flash` defaulting to deep reasoning latency (>10–22s) and experiencing temporary `503` high-demand responses, whereas `gemini-3.5-flash-lite` (explicitly recommended by Gemini API deprecation notices) returned structured JSON in ~1.8s–3.6s with 100% accuracy across the 30-case evaluation.
3. **No secondary LLM generation for Brief/Questions**: Using fixed templates + verified quotes makes the final output predictable, testable, and free from AI embellishment before quoting.
