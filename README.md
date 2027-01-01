# BriefReady

**No quote, no Confirmed.**

BriefReady turns vague client project messages (English, Hindi, and Hinglish) into structured briefs for freelancers and small web/design teams before quoting. Every `Confirmed` point is backed by an exact, word-boundary-verified quote from the client's original text or merged follow-up replies, with automatic contradiction detection for conflicting dates, counts, and page lists.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4
- Google Gemini API (`@google/genai`) with structured JSON output (`gemini-3.5-flash-lite`)
- Zod schema validation
- Browser `localStorage` autosave (no accounts or database)
- Vitest

## Setup

1. Clone the repository and install dependencies:

```bash
git clone https://github.com/amansingh498/BriefReady.git
cd BriefReady
npm install
```

2. Create `.env.local` from `.env.example` and add your server-side Gemini API key:

```bash
cp .env.example .env.local
```

`.env.example`:

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

> Never commit `.env.local` or place `GEMINI_API_KEY` in client code or Git.

## Start locally

```bash
npm run dev
```

Open `http://localhost:3000`.

For a production build locally:

```bash
npm run build && npm run start
```

## Test

Run typecheck and unit tests (`vitest`):

```bash
npm run typecheck && npm test
```

Run the 30-case synthetic evaluation against a running server (default `http://127.0.0.1:3000` with 4,500ms pacing):

```bash
node src/eval/score.mjs http://127.0.0.1:3000 4500
```

## Deploy to Vercel

1. Link the project and configure server environment variables (`GEMINI_API_KEY` as secret, `GEMINI_MODEL=gemini-3.5-flash-lite`):

```bash
vercel link
vercel env add GEMINI_API_KEY production
vercel env add GEMINI_MODEL production
```

2. Deploy production:

```bash
vercel --prod
```
