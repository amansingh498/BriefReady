# Changes Log

Summary of key product and engineering changes made during the BriefReady build:

1. **Single final sprint scope**: Rounds 2 and 3 of the earlier plan were consolidated into one final 5-hour sprint, prioritizing core quote verification, reliability, and clear UX over secondary features.
2. **Budget added to Top 5 questions**: Question ranking weights `budget` (`priceImpact: 3, scopeImpact: 2`) alongside `deadline`, `pages`, `responsibilities`, and `definition_of_done` so pricing blockers appear immediately in the top 5 questions.
3. **Whole-word and sentence-level deterministic checks**:
   - Quote verification enforces Unicode word boundaries (`[\p{L}\p{M}\p{N}_]`) while ignoring case and whitespace runs only, preserving exact `[start, end]` positions.
   - Status rules evaluate the full enclosing sentence around each quote for hedging (`maybe`, `might`, `not sure`) and negation (`don't`, `do not`, `no need`, `without`, adding `"Possible exclusion: confirm"`).
4. **Optional `constraints` & cross-slot `content`/`responsibilities` coverage**: Added `constraints` alongside the 9 core checklist slots so platform limits and exclusions are captured without inflating `Missing` counts. Added general deterministic cross-slot rules so confirmed content-ownership statements (such as `"We'll send the photos"`) satisfy `responsibilities` (and asset-related `responsibilities` items satisfy `content`) without suppressing copywriting follow-up questions when text copy is unstated.
5. **`GEMINI_MODEL` updated from `gemini-3.8-flash` to `gemini-3.5-flash-lite`**: Initial live Vercel testing with `gemini-3.8-flash` hit the 12s per-attempt timeout (`502`) due to reasoning latency and `503` high-demand spikes. Benchmarking confirmed `gemini-3.5-flash-lite` completes structured extraction in ~1.8s–3.6s with 100% recall across all 30 evaluation cases.
6. **Client reply merge added (`feat/client-reply-merge`)**: Added multi-message reply merge with browser PII masking, duplicate/bad-input validation, message provenance labels (`Original request`, `Reply 1`, ...), a reversible `Reply change history` log, and `Undo` snapshots.
7. **Contradiction detector added (`feat/contradiction-detector`)**: Added deterministic conflict detection for conflicting dates, numeric counts/budgets, and competing or count-mismatched page lists; flags both quotes `Unclear`, renders clickable source pairs, and prioritizes contradiction-resolution questions.
8. **Hinglish request support added (`feat/hinglish-support`)**: Added verbatim Hinglish quoting instructions plus deterministic Hinglish vague (`jaldi`, `accha sa`, `turant`, `badhiya sa`), hedge (`shayad`, `confirm nahi`, `pata nahi`), negation (`nahi`, `bina`, `zaroorat nahi`), and content-ownership rules (`hum bhej denge`).
9. **Remaining scope exclusions**: User accounts, database persistence, and live user feedback collection remain intentionally unbuilt per product constraints.
