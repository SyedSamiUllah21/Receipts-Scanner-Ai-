# Noble Petty Cash

Next.js app: capture a bill, an AI model reads it, the user checks it, Operations verifies it.

## Run

1. `npm install`
2. Copy `.env.example` to `.env.local` and add `GEMINI_API_KEY` and `OPENROUTER_API_KEY`.
3. `npm run dev`, then open http://localhost:3000

Without a key everything works except automatic reading; details are typed in by hand.

## Change

- Companies, payment accounts, categories, currencies: `lib/config.ts`
- What the model is asked for, and which models are tried: `lib/gemini.ts`
- Checks on each claim: `lib/checks.ts`

## Where data is kept

This is a demo: bills and claims stay in the visitor's own browser (`lib/db.ts`, IndexedDB). Another person or device
does not see them, and clearing site data deletes them. The server only passes a bill to the models and keeps nothing.
Photos go first to Particle-1, a free model on OpenRouter, and **its provider, Particle AI, may keep them and train on them**. If it fails or is slow,
Gemini reads the bill. PDFs go straight to Gemini. To turn the free model off, set `OPENROUTER_FREE_MODEL` to an empty value.
There is no sign-in, so anyone with the link can use up the Gemini quota and the OpenRouter credit.

## Deploy on Vercel

Set `GEMINI_API_KEY`, and `OPENROUTER_API_KEY` for the free first model and the paid backup, in the project's environment variables. Pushes to `main` deploy automatically.

## Test

- `npm test`: totals, dates, duplicates and misread checks
- `node tests/receipts/make.mjs`, then `node tests/receipts/accuracy.mjs`: 31 sample receipts against real Gemini
