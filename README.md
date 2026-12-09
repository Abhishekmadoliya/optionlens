# OptionLens

Options strategy analyser: upload an option-chain snapshot, build a 1–4 leg strategy, see payoff, risk, IV and Greeks.
TypeScript throughout: Next.js (App Router) · NestJS · PostgreSQL (TypeORM + migrations) · MongoDB (Mongoose).

## Live Deployment

- **Web App:** https://optionlens-zeta.vercel.app
- **API Health:** https://optionlens-11ut.onrender.com/health
- **Demo Login:** `demo@optionlens.dev` / `Demo@12345`
- **Sample CSV:** `sample/nifty_chain.csv` (also downloadable at https://optionlens-zeta.vercel.app/nifty_chain.csv and linked on the dashboard). Enter **spot `24000`**, **lot size `75`**, **snapshot `2026-12-08T10:00` (IST)**.
- *Note on free tiers:* On Render free tier, the API spins down after inactivity; the first request after idle may take 30–60 seconds to wake up.

## Run Locally

```bash
docker compose up --build
```

Web: http://localhost:3000 · API: http://localhost:4000/health

No manual steps: migrations run automatically when the API starts, and the demo user is seeded (`SEED_DEMO=true`).

### Tests & Verification (one command per suite)
- **API unit tests (engine, CSV validator, explain post-check):** `cd api && npm ci && npm test` (or `npm test` at the repo root after installing `api` deps).
- **Part B review suite:** `cd review && npm ci && npm test` (14 pass on `fixed.ts`; `npm run test:original` fails 13 of 14 on `original.ts` by design).
- **End-to-end smoke script (with Docker stack running):** `node scripts/smoke.mjs`

### Environment Variables
Copy `.env.example` to `.env` (never commit `.env`).
- `DATABASE_URL` / `DATABASE_SSL` (`false` locally, `true` for hosted Postgres like Neon or Supabase)
- `MONGO_URL` (`mongodb://mongo:27017/optionlens` locally, `mongodb+srv://...` for MongoDB Atlas)
- `JWT_SECRET`, `SEED_DEMO` (`true` to auto-seed `demo@optionlens.dev`), `RISK_FREE_RATE` (`0.065`)
- `EXPLAIN_PROVIDER` (`mock` default, or `llm` using Google Gemini via `@google/genai` with `GEMINI_API_KEY` and `GEMINI_MODEL`, default `gemini-4-hydrogen`)
- `NEXT_PUBLIC_API_URL` (baked into the Next.js build) and `CORS_ORIGIN` (comma-separated allowed origins on the API)

## Architecture

```
web (Next.js)  ──JWT──▶  api (NestJS)  ──▶ PostgreSQL: users, strategies, legs   (TypeORM, SQL migration)
                            │          └─▶ MongoDB: chain snapshots, result snapshots (Mongoose)
                            └── engine/  pure TypeScript: no DB, no HTTP, no Nest imports
```

- **Engine** (`api/src/engine`): `normal.ts` (cdf/pdf) · `bs.ts` (price, Greeks) · `iv.ts` (solver) · `time.ts` · `payoff.ts` (exact payoff) · `analyse.ts` (orchestration). Nest modules only call `analyse()`.
- **Why two databases:** Postgres holds relational, user-owned data (strategies → legs). Mongo holds bulky, schema-flexible, write-once documents (a chain has hundreds of rows; a result has a curve of ~120 points).
- **Auth:** bcrypt password hashes, JWT bearer tokens, `AuthGuard` on every route except signup/login/health. Every Mongo and Postgres query is scoped by user id.
- **Errors:** global `AllExceptionsFilter` returns `{statusCode, message, errors?}`. Engine failures map to 422; CSV failures to 400 with per-row errors.
- **Explain:** `ExplainService` interface with `LlmExplainService` (Google Gemini Interactions API via `@google/genai`) and `MockExplainService`, chosen by `EXPLAIN_PROVIDER`. The prompt is in `api/src/explain/prompt/explain.prompt.ts`. The model only receives a compact `FACTS` object, never raw data. `ExplainController` runs a numeric post-check (`findInventedNumbers`) and falls back to `MockExplainService` if the LLM call fails or invents numbers outside `FACTS`.
- **Frontend state:** plain React state + one `api()` wrapper. No state library, since no state is shared across pages beyond the token.
- **Nice-to-have chosen:** IV / days-forward sliders. They call `POST /analysis` with `persist:false`, so previews are not stored; stale responses are discarded.

## Decimals, rounding, time zones

- Prices and P&L use JS `number` (IEEE double). Option premiums are ≤ 2 decimals, lots and lot sizes are integers, and every payoff sum is integer × 2-decimal numbers, so error is ~1e-10 rupees. Money is rounded once, at the output boundary, to 2 dp. Greeks to 4–6 dp. IV to 6 dp. Comparisons inside the payoff code use an epsilon of 1e-9.
- A production ledger should use integer paise or a decimal library. Not done here; see limitations.
- Strike columns are `numeric(12,2)` in Postgres (returned as numbers).
- **Time zones:** expiry is the instant `<expiry>T15:30:00+05:30`. A snapshot time without an offset (e.g. from the datetime-local input) is interpreted as IST. T = (expiry − snapshot) in milliseconds ÷ (365 × 86 400 000), i.e. calendar days ÷ 365. A snapshot at or after expiry is rejected, at upload and again in the engine.

## How the engine works

### Rules implemented
- Black–Scholes, European, no dividends, r = 6.5% (`RISK_FREE_RATE`).
- IV solved per leg from its LTP by Newton–Raphson inside a bisection bracket [0.01%, 500%]. Newton is used when its step stays in the bracket, else bisection. The bracket always shrinks, so it cannot diverge. If no IV exists (price below discounted intrinsic, zero price, above the theoretical max, no time value, no convergence) the leg is **marked** with a status, excluded from Greeks and the "today" curve, and a warning is shown. Nothing throws.
- Greeks per unit: delta N(d1) (call) / N(d1)−1 (put); gamma φ(d1)/(Sσ√T); theta = annual theta ÷ 365; vega = Sφ(d1)√T ÷ 100. Position Greeks = per-unit × (+1 for BUY, −1 for SELL) × lots × lot size. Verified against finite differences of the price in the tests.
- **Payoff is exact.** Expiry P&L is piecewise linear with kinks only at strikes. So max/min occur at S = 0 or a strike; above the highest strike the slope is the net signed call quantity (puts are worth 0). If that slope is > 0, profit is **Unlimited**; if < 0, loss is **Unlimited**. Breakevens are the zero crossings of the straight segments, plus the last ray. Nothing is read from a sampled grid. (The chart grid is only for drawing.)
- "Today" curve: Σ ± qty × (BS(S, K, T, r, IV_leg) − entry premium) over a range of spot prices.

### Worked example: bull call spread (1 lot, lot size 75)
BUY 24000 CE @ ₹200 · SELL 24200 CE @ ₹100.

1. **Net premium:** pay 200, receive 100 → net debit 100 per unit × 75 = **₹7,500**.
2. **Max loss:** both calls expire worthless (S ≤ 24000), so you lose exactly the debit: **₹7,500**.
3. **Max profit:** at S ≥ 24200 the spread is worth 200 (24200 − 24000). Profit = (200 − 100) × 75 = **₹7,500**.
4. **Breakeven:** the long call must recover the net debit: 24000 + 100 = **24,100**. Check: at 24,100 the long call is worth 100, the short call 0, so 100 − 100 = 0.

Unit-test version: `api/src/engine/engine.spec.ts` → "bull call spread". The iron condor (credit 80, wings 100 → max profit ₹6,000, max loss ₹1,500, breakevens 23,820 / 24,180), the short straddle (Unlimited loss) and the long straddle (Unlimited profit) are checked the same way.

## What is tested
- `api/src/engine/engine.spec.ts` (hand-calculated results): bull call spread, iron condor, short and long straddle, short put, lot scaling; IV solver recovering known volatilities (calls, puts, short and long maturities) and returning a status for impossible prices; put–call parity C − P = S − K·e^(−rT); a textbook Black–Scholes value (S=K=100, T=1, r=5%, σ=20% → 10.4506 / 5.5735); Greeks vs finite differences; time-to-expiry (hand-computed 28 d 6 h 10 min); expiry rejection; a leg without IV; today curve converging to expiry payoff.
- `api/src/chains/csv.spec.ts`: bid > ask, negative price, duplicate, missing column, mixed expiry.
- `api/src/explain/explain.spec.ts`: numeric post-check accepting formatted numbers from `FACTS`, rejecting invented/re-rounded numbers, and verifying `MockExplainService` output.

## Known limitations (honest list)
- One expiry and one symbol per uploaded chain. Legs use the chain's LTP as the entry price (not bid/ask).
- IV is per leg, with no smile model between strikes. The "today" curve holds each leg's IV constant as spot moves.
- Intrinsic-value check uses the spot-based discounted bound as the assignment specifies. Real index options are priced off futures/forwards, so deep ITM legs can legitimately fail to produce an IV.
- If a payoff segment is flat at exactly zero P&L (an unusual structure), only its end nodes are reported as breakevens.
- Money is `number`, not integer paise (see above). No dividend or settlement-charge modelling. Charges, brokerage and slippage are not included in P&L.
- No rate limiting on auth routes, no refresh tokens, token kept in `localStorage`.
- Web types in `web/lib/types.ts` are a hand-kept copy of the engine types; a shared package would be the next step.
- The "no investment advice" rule in LLM output is enforced by the prompt; the "use only numbers from `FACTS`" rule is enforced by both the prompt and the `findInventedNumbers` post-check.
