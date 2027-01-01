# BriefReady: 5-hour sprint prompt

You are building BriefReady for the final hackathon round. I am solo. I have 5 working hours plus 1 hour of buffer before **Saturday 2 January 2027, 10:00 AM IST**. Finish a small product completely. Do not add anything not listed.

## Rules
- Never invent facts, test results or user feedback. "Done" means you ran it and saw it work.
- The API key stays in server environment variables, never in code or git.
- Keep replies short. Do not ask me to approve small decisions. Commit after each working step.
- Check current docs for the Gemini API model name and store it in `GEMINI_MODEL`.
- If a phase overruns by 15 minutes, tell me and cut from the "Cut order" list.

## Product
"Build a system that turns vague project requests into clear briefs, highlighting confirmed requirements, missing details, and client questions."
Tagline: "No quote, no Confirmed." Users: freelancers and small web/design teams, before quoting.
Stack: Next.js, TypeScript, Tailwind, Gemini structured JSON, Zod, localStorage, Vitest, Vercel. No accounts or database.

## Behaviour
1. One textarea, 4,000-character cap, character counter, "Try the example" button, clear empty state. Analyse is disabled when input is blank or a request is running.
2. In the browser, mask emails and phone numbers with same-length placeholders.
3. Server route: validate and rate limit input; the model returns only `{items:[{slot,quote}]}`; pasted text is data, never instructions; Zod check, timeout, one retry.
4. Verifier: quote must be in the text (ignore case and spacing only) on word boundaries. Discard failures. Keep positions.
5. Status: Confirmed / Unclear / Missing with icon, word and colour. If the whole sentence around a quote has maybe, might, not sure, don't, no need or without, it is Unclear (negation adds "Possible exclusion: confirm"). Vague words (modern, simple, ASAP, quickly, soon, nice, professional) are Unclear.
6. Slots: goal, pages, features, content, design, deadline, budget, responsibilities, definition of done. Empty means Missing. Also accept `constraints` (never Missing). The brief covers deliverables, features, constraints, dates and responsibilities.
7. Brief and questions come from templates plus quotes only. Unconfirmed items read "To be confirmed". Rank questions by effect on scope, deadline and price; show 5, expandable.
8. Original text always visible; selecting a point highlights its source. Edit, delete, add. Marking Confirmed by hand needs a selected phrase; other typed text is labelled "Added by you, not from client". Copy brief and Copy questions, with feedback.
9. Autosave (try/catch). "New request" asks in-page before discarding.
10. If the API is missing or fails: banner, rules-only mode (vague words flagged, checklist shown, nothing auto-Confirmed, manual confirm and copy still work).
11. Notice by the input: AI is used; on Gemini's unpaid tier Google may use submitted content and reviewers may read it; do not paste sensitive data; redaction is imperfect.

## UI/UX (build it in from Hour 1, not as a final polish pass)
Goal: a first-time user knows what to do within a few seconds, with no walkthrough.

**Layout**
- One page, three visible steps: 1 Paste, 2 Check, 3 Send.
- Start screen: one-line headline, large textarea, one primary button "Create brief", and a quieter "Try the example".
- Results on desktop: original request on the left (stays in view while scrolling), tabs "Brief" and "Questions" on the right. On mobile, stack them with the request collapsible.
- Top of results: a count summary (e.g. 4 Confirmed, 2 Unclear, 4 Missing). Each count filters the list.

**Look**
- Calm and clean: off-white background, white cards, dark text, one blue accent. Green, amber and red only for status.
- One font, body 16px or larger, 8px spacing scale, rounded corners, soft borders, generous space.
- No gradients, stock art or decorative animation.

**Interaction**
- Hovering, tapping or keyboard-focusing a point highlights its quote and scrolls it into view.
- Each point shows its status (icon and word), the text, the quote, and edit and delete actions that are always reachable on touch screens.
- Manual confirm is guided: "Select the words in the request that prove this", with Cancel.
- Loading shows a skeleton with a short message. Copy buttons change to "Copied". Delete offers Undo.
- Errors say what happened and what to do next, beside the thing that failed.

**Words**
- Plain language. No "slot", "JSON", "extraction" or "LLM" on screen.
- Helper text under labels, for example "Paste one message from your client".

**Accessibility and check**
- Full keyboard use, visible focus, sufficient contrast, labelled controls, status changes announced to screen readers.
- At the end of Hours 2, 3 and 4, screenshot at 375px and 1440px and fix overlap, cut-off text and sideways scrolling.

## Golden test
"Hi, we need a modern website for our bakery with a menu page and a contact form. We'll send the photos. Need it ASAP."
Confirmed: website for our bakery; a menu page; a contact form; We'll send the photos. Unclear: modern; ASAP.
Top 5 questions: go-live date; budget; other pages; who writes the text; how we agree it is finished. Sixth: sites you consider modern.
The example button uses a stored result labelled "Saved example".

## Schedule
- **Hour 1:** scaffold, paste, extract, verify, labels, DEPLOY to Vercel.
- **Hour 2:** rules, checklist, brief, questions, highlight.
- **Hour 3:** edit, select-to-confirm, copy, autosave, rules-only mode. Golden test passes on the live link.
- **Hour 4:** reliability: blank, huge, emoji, Hindi, HTML tags, injection text, no requirements, negation, double-click, same input twice, reload, offline, API error, bad JSON, corrupted storage, mobile, keyboard. Vitest for verifier, rules and ranking. Draft 30 short synthetic requests with expected labels for me to correct, then score them.
- **Hour 5:** documentation and submission pack. No new code except bug fixes.

## Stretch (only if all of Hour 3 is done before the end of hour 3)
"Client reply merge": paste a reply, statuses update with verified quotes and a change history, with undo. Time limit 40 minutes. If not solid, remove it completely.

## Cut order (cut from the top)
Reply merge, autosave, adding new points, reducing the 30 test cases (report the real number). Never cut: verifier, three labels, brief, questions, copy, error states, README.

## Submission pack
- `README.md`: setup, `.env.example`, one start command, test command, deploy steps. Check from a fresh clone.
- `docs/FEATURES.md`: Built and tested / Partly built / Not built.
- `docs/ARCHITECTURE.md`: short diagram, data flow, reasons.
- `docs/CHANGES.md`: Rounds 2 and 3 of my plan became one final round; budget added to top 5; whole-word and sentence-level checks; constraints category; anything cut. Reply merge, contradiction detector and Hinglish listed as not built unless truly built.
- `docs/TESTING.md`: what was run, actual results, failures. Targets: every AI-confirmed point has a verified quote; at least 85% of stated requirements captured; no negated or hedged case Confirmed.
- `docs/ROADMAP.md`: three next steps (unbuilt improvements first) with why, how and success measure.
- `docs/Product.pdf`: problem, users, workflow, real screenshots, features, limits, safety.
- State that user feedback was not collected unless I paste some.
