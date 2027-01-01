# Roadmap

Completed from the earlier roadmap: **Client Reply Merge** (shipped on `feat/client-reply-merge`). Remaining prioritized improvements:

## 1. Contradiction Detector

- **Why**: Long email threads or merged client replies often contain conflicting requirements (e.g., `"no user accounts"` vs `"members log in"`, or conflicting dates, counts, and page lists), which currently appear without warning the freelancer.
- **How**: Add a deterministic conflict pass across verified spans in the same slot (comparing conflicting dates, numeric counts/budgets, and page lists) and render an `Unclear` conflict alert linking both source quotes side by side.
- **Success measure**: Flags ≥90% of seeded date, count, and page-list contradictions in unit and live tests with 0 false-Confirmed resolutions.

## 2. Hinglish & Mixed-Script Normalization

- **Why**: Many South Asian small-business clients write requests in Romanized Hindi mixed with English (e.g., `"website jaldi chahiye"`, `"accha sa design"`, `"shayad blog chahiye"`, `"nahi chahiye"`), where English-only hedge/negation/vague lists miss uncertainty markers.
- **How**: Expand the deterministic rule dictionaries in `src/lib/rules.ts` with common Romanized Hindi uncertainty (`shayad`, `confirm nahi`, `pata nahi`), negation (`nahi`, `nahi chahiye`, `zaroorat nahi`, `bina`), and vague/urgency (`jaldi`, `turant`, `accha sa`, `theek thak`) phrases while preserving strict verbatim quoting.
- **Success measure**: Achieves ≥85% capture and 0 false-Confirmed negations/hedges on Hinglish synthetic test cases without degrading English/Devanagari precision.

## 3. Export & Quote Handoff Templates

- **Why**: Teams often paste confirmed briefs straight into Notion, Linear, or proposal PDFs with line-item placeholders.
- **How**: Add optional Markdown and JSON brief copy presets alongside plain-text copy while keeping unconfirmed fields strictly `"To be confirmed"`.
- **Success measure**: One-click Markdown/plain export passes round-trip formatting checks across all brief slots.
