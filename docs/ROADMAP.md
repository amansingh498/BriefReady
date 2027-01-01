# Roadmap

Completed from the sprint roadmap: **Client Reply Merge** (`feat/client-reply-merge`), **Contradiction Detector** (`feat/contradiction-detector`), and **Hinglish Request Support** (`feat/hinglish-support`). Next three product improvements:

## 1. Export & Quote Handoff Templates

- **Why**: Teams often paste confirmed briefs straight into Notion, Linear, or proposal PDFs with line-item placeholders.
- **How**: Add optional Markdown and JSON brief copy presets alongside plain-text copy while keeping unconfirmed fields strictly `"To be confirmed"`.
- **Success measure**: One-click Markdown/plain export passes round-trip formatting checks across all brief slots.

## 2. Team Preset Slot Templates

- **Why**: Brand identity, e-commerce, and web-app teams sometimes need custom industry prompts (e.g., SKU count or ERP integrations) without diluting BriefReady's core 9 categories.
- **How**: Add optional read-only template presets that map specialized items onto existing `features` or `constraints` slots without altering `"No quote, no Confirmed"` rules.
- **Success measure**: Zero regressions on the core 9-slot checklist and Golden test while improving quote capture on specialized briefs.

## 3. Shareable Read-Only Brief Snapshot Links

- **Why**: Freelancers reviewing scope with a colleague or client often want a clean link instead of pasting raw text into chat.
- **How**: Encode the verified brief state (excluding raw unmasked PII) into a compressed URL fragment or optional lightweight share store with zero login required.
- **Success measure**: Shared links render the exact same Confirmed/Unclear/Missing counts and `"To be confirmed"` brief cleanly across mobile and desktop.
