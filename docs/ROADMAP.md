# Roadmap

Completed from the earlier roadmap: **Client Reply Merge** (`feat/client-reply-merge`) and **Contradiction Detector** (`feat/contradiction-detector`). Remaining prioritized improvements:

## 1. Hinglish & Mixed-Script Normalization

- **Why**: Many South Asian small-business clients write requests in Romanized Hindi mixed with English (e.g., `"website jaldi chahiye"`, `"accha sa design"`, `"shayad blog chahiye"`, `"nahi chahiye"`), where English-only hedge/negation/vague lists miss uncertainty markers.
- **How**: Expand the deterministic rule dictionaries in `src/lib/rules.ts` with common Romanized Hindi uncertainty (`shayad`, `confirm nahi`, `pata nahi`), negation (`nahi`, `nahi chahiye`, `zaroorat nahi`, `bina`), and vague/urgency (`jaldi`, `turant`, `accha sa`, `theek thak`) phrases while preserving strict verbatim quoting.
- **Success measure**: Achieves ≥85% capture and 0 false-Confirmed negations/hedges on Hinglish synthetic test cases without degrading English/Devanagari precision.

## 2. Export & Quote Handoff Templates

- **Why**: Teams often paste confirmed briefs straight into Notion, Linear, or proposal PDFs with line-item placeholders.
- **How**: Add optional Markdown and JSON brief copy presets alongside plain-text copy while keeping unconfirmed fields strictly `"To be confirmed"`.
- **Success measure**: One-click Markdown/plain export passes round-trip formatting checks across all brief slots.

## 3. Team Preset Slot Templates

- **Why**: Brand identity, e-commerce, and web-app teams sometimes need custom industry prompts (e.g., SKU count or ERP integrations) without diluting BriefReady's core 9 categories.
- **How**: Add optional read-only template presets that map specialized items onto existing `features` or `constraints` slots without altering `"No quote, no Confirmed"` rules.
- **Success measure**: Zero regressions on the core 9-slot checklist and Golden test while improving quote capture on specialized briefs.
