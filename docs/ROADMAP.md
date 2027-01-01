# Roadmap

The top three next improvements prioritize unbuilt capabilities from the sprint cut list and evaluation gaps:

## 1. Client Reply Merge (Diff + Undo)

- **Why**: Freelancers rarely get all answers in one email; after sending BriefReady's Top 5 questions, clients reply with partial answers that need to promote `Unclear` or `Missing` items to `Confirmed` without overwriting existing verified quotes.
- **How**: Add a secondary `"Paste client reply"` flow that appends the reply with a speaker delimiter, runs `/api/analyze` on the reply text only, matches candidates against open `Missing` / `Unclear` slots, shows a before/after diff log (`Missing -> Confirmed`), and stores a reversible snapshot for one-click Undo.
- **Success measure**: ≥90% of answered follow-up points update the corresponding slot with a verified reply quote, and 100% of merges remain cleanly reversible via Undo.

## 2. Contradiction Detector

- **Why**: Long email threads or forwarded Slack chains often contain conflicting requirements (e.g., `"no user accounts"` in paragraph 1 and `"members log in to view invoices"` in paragraph 3), which currently appear as separate items without warning the freelancer.
- **How**: Add a deterministic conflict pass across verified spans in the same slot (comparing negated vs. affirmative phrases, conflicting numeric budgets/dates, or mutually exclusive constraints) and render an `Unclear` conflict alert linking both source quotes side by side.
- **Success measure**: Flags ≥90% of seeded multi-sentence budget, timeline, and exclusion contradictions in an expanded 20-case conflict test suite with 0 false-Confirmed resolutions.

## 3. Hinglish & Mixed-Script Normalization

- **Why**: Many South Asian small-business clients write requests in Romanized Hindi mixed with English (e.g., `"website jaldi chahiye"`, `"blog ki zaroorat nahi hai"`, `"paisa abhi fix nahi hai"`), where English-only hedge/negation/vague lists miss uncertainty markers.
- **How**: Expand the deterministic rule dictionaries in `src/lib/rules.ts` with common Romanized Hindi uncertainty (`shayad`, `confirm nahi`, `abhi decide nahi`), negation (`nahi chahiye`, `zaroorat nahi`, `bina`), and urgency (`jaldi`, `turant`, `fatafat`) phrases while preserving strict exact-substring verification.
- **Success measure**: Achieves ≥85% capture and 0 false-Confirmed negations/hedges on a 20-case Hinglish synthetic evaluation set without degrading English/Devanagari precision.
