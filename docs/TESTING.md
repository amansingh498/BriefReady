# Testing Report

> **User feedback note:** User feedback was not collected for this submission.

## Evaluation Scope & Disclaimers

- **Drafted labels not yet reviewed by user:** The 30 synthetic requests and expected labels in [`src/eval/synthetic30.json`](../src/eval/synthetic30.json) were drafted by the agent and have **not yet been reviewed by the user**.
- **Prompt & rule changes:**
  - After live Playwright testing observed `"a modern website for our bakery"` bleeding `"modern"` into `goal`, `SYSTEM_INSTRUCTION` in [`src/app/api/analyze/route.ts`](../src/app/api/analyze/route.ts) was updated once in commit `66da1fd` to keep style modifiers out of `goal`.
  - Per user request after the initial run, commit `45a5674` added general cross-slot satisfaction rules between `content` ownership statements and `responsibilities` (while keeping `"Who writes the text?"` in ranked questions) and updated `missingSlots` in `synthetic30.json` (`case-01`, `case-18`, `case-30`) to match.
  - Feature commit `b26abbf` (`feat/hinglish-support`) added Hinglish rule 7 in `SYSTEM_INSTRUCTION`, Hinglish vague/hedge/negation patterns and cross-slot Hinglish ownership matching in [`src/lib/rules.ts`](../src/lib/rules.ts), and Hinglish asset/copy question keywords in [`src/lib/questions.ts`](../src/lib/questions.ts).
  - No rule or prompt was changed after the final re-run (`task-755`) reported below.
- **Scope of 100% score:** The 100% metrics below apply **only to this 30-case synthetic set** (using `gemini-3.5-flash-lite`).

## Summary Targets vs. Observed Results

| Target | Observed Result | Status |
| :--- | :--- | :--- |
| Every AI-confirmed point has a verified quote | **94 / 94 (100.0%)** verified across live 30-case eval + 35 unit tests | Met |
| At least 85% of stated requirements captured | **113 / 113 (100.0%)** expected items captured across live 30-case eval | Met |
| No negated or hedged case marked `Confirmed` | **0** false-confirmed unclear items across live 30-case eval + unit tests | Met |

## Automated Test Suite (`npm run typecheck && npm test`)

- **TypeScript (`tsc --noEmit`)**: Passed with 0 errors.
- **Vitest (`vitest run`)**: **6 test files, 35 / 35 tests passed**:
  - [`src/lib/__tests__/engine.test.ts`](../src/lib/__tests__/engine.test.ts) (9 tests): PII same-length redaction, case/whitespace quote matching, partial-word rejection, Hindi word boundaries, hedge/negation sentence rules, vague-word rules-only fallback, optional `constraints`, general `content` <-> `responsibilities` cross-slot coverage (while preserving `"Who writes the text?"`), Golden test items/brief/top-5+6th questions.
  - [`src/lib/__tests__/reliability.test.ts`](../src/lib/__tests__/reliability.test.ts) (7 tests): Emoji around/inside quotes, Hindi combining vowel boundaries, literal HTML tag handling, empty-requirement messages, unclear constraints reading `"To be confirmed"`, 4,000-char payload stability, corrupted/`QuotaExceeded` `localStorage` handling.
  - [`src/lib/__tests__/merge.test.ts`](../src/lib/__tests__/merge.test.ts) (4 tests): Reply merge status updates (`Unclear`/`Missing` -> `Confirmed`), message provenance tags, PII redaction in replies, duplicate repeat-paste rejection, rules-only reply fallback, no-requirement replies, and Undo restoration.
  - [`src/lib/__tests__/contradictions.test.ts`](../src/lib/__tests__/contradictions.test.ts) (5 tests): Conflicting dates across messages (`March 10` vs `April 5`), page count vs page list mismatch (`3-page` vs 5 named pages), competing multi-page lists vs safe additive single pages, conflicting numeric counts and budget amounts, bad/empty inputs and idempotent re-checks.
  - [`src/lib/__tests__/hinglish.test.ts`](../src/lib/__tests__/hinglish.test.ts) (4 tests): Verbatim Hinglish quoting and `jaldi`/`accha sa`/`shayad`/`nahi`/`bina`/`confirm nahi` status rules, Hinglish `content` <-> `responsibilities` cross-slot coverage (while preserving `"Who writes the text?"`), Hinglish PII redaction and rules-only fallback, bad/empty input, repeat calls, and English Golden test preservation.
  - [`src/app/api/analyze/__tests__/route.test.ts`](../src/app/api/analyze/__tests__/route.test.ts) (6 tests): Blank/oversized/malformed request rejection (`400`), missing `GEMINI_API_KEY` (`503 NO_API_KEY`), malformed-JSON retry recovery, persistent invalid-output `502`, `<client_request>` injection escaping, IP rate limiting (`429`).

## Live Production 30-Case Synthetic Evaluation

Run after final code commit (`b26abbf`) against `https://briefready-phi-pearl.vercel.app` (`node src/eval/score.mjs https://briefready-phi-pearl.vercel.app 4500`, `GEMINI_MODEL=gemini-3.5-flash-lite`):

- **Cases tested**: 30 / 30 (golden, clear, vague, hedged, negated `don't`/`no need`/`without`, constraints, no-requirements, PII, emoji, Hindi, HTML tags, prompt injection)
- **Expected requirements captured**: 113 / 113 (**100.0%**)
- **Exact status matches (`Confirmed` / `Unclear`)**: 113 / 113 (**100.0%**)
- **Confirmed items with exact verified source slice**: 94 / 94 (**100.0%**)
- **Negated/hedged items wrongly marked `Confirmed`**: **0**
- **Failures**: `[]`

## Live Browser Verification (`1440px` & `375px` Headless Playwright)

Run against `https://briefready-phi-pearl.vercel.app` in headless Chromium (`Playwright`) after `b26abbf`:

- **Core & Golden checks (12 / 12 passed)**: Blank submit disabled, AI/privacy notice present, live Golden test returned 4 Confirmed (`website for our bakery`, `menu page`, `contact form`, `We'll send the photos` noting `"Also covers Responsibilities"`) + 2 Unclear (`modern`, `ASAP`) + 2 Missing (`Budget`, `Definition of done` — `Responsibilities` not Missing), quote highlight `<mark>` visible on focus, Top 5 questions include `"who writes the text"` and expand to 6th question about `"modern"`, `Copy questions` -> `"Copied"`, guided select-to-confirm prompt + Cancel, manual edit labelled `"Added by you, not from client"`, Delete + Undo restore, reload `localStorage` autosave restore, `"Try the example"` `"Saved example"` badge.
- **Client reply merge checks (all passed)**: Duplicate reply rejected with inline error, reply email PII masked before sending, `Reply change history` & `Client quote (Reply 1)` provenance displayed, `Undo Reply 1` restored prior state cleanly.
- **Contradiction detector checks (all passed)**: Detected conflicting dates (`March 10` vs `April 5`) and page count/list mismatch (`3-page` vs `Home, About, Menu, Catering, Contact`) across `Original request` and `Reply 1`, clicked quote chip highlighted `April 5` in `Reply 1`.
- **Hinglish request checks (all passed)**: Hinglish email & phone PII masked before sending (`piiNotice`), live AI returned verified verbatim quotes (`bakery ke liye`, `website`, `menu page`, `contact form`, `Photos hum bhej denge` with `"Also covers Responsibilities"`), `accha sa`, `Jaldi`, `blog` (`Shayad`), and `User login nahi chahiye` flagged `Unclear`.
- **Viewport checks (`1440x900` & `375x812`)**: `scrollWidth === innerWidth` (`docOverflow: false`), `bodyFontSize: 16`, 0 out-of-bounds controls, 0 clipped text controls, 0 button overlaps, 0 console/page errors.

## Prior Failure Investigated & Fixed

- Initial live Vercel check using `gemini-3.8-flash` failed (`502 UPSTREAM_FAILED`) due to >12s reasoning latency and temporary `503` high-demand responses. Switching `GEMINI_MODEL` to `gemini-3.5-flash-lite` (`5a2b4bc`) and separating style modifiers from `goal` (`66da1fd`) resolved the issue on live Vercel production.
