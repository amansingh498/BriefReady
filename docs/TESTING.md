# Testing Report

> **User feedback note:** User feedback was not collected for this submission.

## Summary Targets vs. Observed Results

| Target | Observed Result | Status |
| :--- | :--- | :--- |
| Every AI-confirmed point has a verified quote | **89 / 89 (100.0%)** verified across 30 eval cases + unit tests | Met |
| At least 85% of stated requirements captured | **113 / 113 (100.0%)** expected items captured across 30 cases | Met |
| No negated or hedged case marked `Confirmed` | **0** false-confirmed unclear items across 30 cases + unit tests | Met |

## Automated Test Suite (`npm run typecheck && npm test`)

- **TypeScript (`tsc --noEmit`)**: Passed with 0 errors.
- **Vitest (`vitest run`)**: **3 test files, 21 / 21 tests passed**:
  - [`src/lib/__tests__/engine.test.ts`](../src/lib/__tests__/engine.test.ts) (8 tests): PII same-length redaction, case/whitespace quote matching, partial-word rejection, Hindi word boundaries, hedge/negation sentence rules, vague-word rules-only fallback, optional `constraints`, Golden test items/brief/top-5+6th questions.
  - [`src/lib/__tests__/reliability.test.ts`](../src/lib/__tests__/reliability.test.ts) (7 tests): Emoji around/inside quotes, Hindi combining vowel boundaries, literal HTML tag handling, empty-requirement messages, unclear constraints reading `"To be confirmed"`, 4,000-char payload stability, corrupted/`QuotaExceeded` `localStorage` handling.
  - [`src/app/api/analyze/__tests__/route.test.ts`](../src/app/api/analyze/__tests__/route.test.ts) (6 tests): Blank/oversized/malformed request rejection (`400`), missing `GEMINI_API_KEY` (`503 NO_API_KEY`), malformed-JSON retry recovery, persistent invalid-output `502`, `<client_request>` injection escaping, IP rate limiting (`429`).

## 30-Case Synthetic Evaluation (`node src/eval/score.mjs`)

Run against a local production `next start` server using `GEMINI_MODEL=gemini-3.5-flash-lite` on all 30 cases in [`src/eval/synthetic30.json`](../src/eval/synthetic30.json) (golden, clear, vague, hedged, negated `don't`/`no need`/`without`, constraints, no-requirements, PII, emoji, Hindi, HTML tags, prompt injection):

- **Cases tested**: 30 / 30
- **Expected requirements captured**: 113 / 113 (**100.0%**)
- **Exact status matches (`Confirmed` / `Unclear`)**: 113 / 113 (**100.0%**)
- **Confirmed items with exact verified source slice**: 89 / 89 (**100.0%**)
- **Negated/hedged items wrongly marked `Confirmed`**: **0**
- **Failures**: `[]`

## Production Build & Server Smoke Checks

- `npm run build` (`Next.js 16.5.3` Turbopack): Passed cleanly.
- Local `next start` smoke check without `GEMINI_API_KEY`: `GET /` -> `200`, `POST /api/analyze` -> `503 NO_API_KEY`, blank input -> `400 INVALID_INPUT`.
- **Live Vercel deployment check (earlier `gemini-3.8-flash` deploy)**:
  - `GET https://briefready-phi-pearl.vercel.app/` -> `200 OK`.
  - `POST https://briefready-phi-pearl.vercel.app/api/analyze` -> **Failed (`502 UPSTREAM_FAILED`)** when configured with `gemini-3.8-flash` due to >12s reasoning latency / `503` high demand on `gemini-3.8-flash`. Fixed in code (`5a2b4bc`) to use `gemini-3.5-flash-lite`; Vercel env update & redeploy pending confirmation.
- **Browser visual & interactive check (`375px` / `1440px`)**: Not yet executed in Chrome because Chrome remote debugging (`chrome://inspect/#remote-debugging`) is currently disabled.
