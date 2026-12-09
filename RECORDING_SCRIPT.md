# Screen Recording Script (5–7 Minutes, English)

Target length: **6:15** (hard cap 7:00). Keep the browser, terminal, and VS Code open before pressing record.

---

## 0:00 – 1:30 | Live App Demo

**Screen:** Browser open at OptionLens `/login`.

- **0:00 – 0:20:**
  > "Hi, this is my walkthrough of OptionLens, an options strategy analyser built with Next.js, NestJS, PostgreSQL, and MongoDB. Let's log in using the seeded demo account."
  - Click **Log in**.

- **0:20 – 0:45:**
  > "On the dashboard, we upload an option-chain CSV. First, let's see what happens if a bad CSV is uploaded—here I have a file with bid above ask, a negative price, and a duplicate strike+type. The API returns 400 with exact 1-based line numbers so the user sees which rows failed."
  - (Optional quick bad-file check, or directly upload `sample/nifty_chain.csv` with Spot `24000`, Lot size `75`, Snapshot `2026-12-08T10:00`.)
  > "Now let's upload the sample NIFTY chain with spot 24,000, lot size 75, and snapshot time 2026-12-08 10:00 IST."
  - Click **Upload**, then click **Build strategy**.

- **0:45 – 1:30:**
  > "In the strategy builder we support 1 to 4 legs and three presets. Let's click **Iron condor**—it picks BUY 23600 PE, SELL 23800 PE, SELL 24200 CE, BUY 24400 CE. Let's save it to Postgres, then click **Analyse**."
  > "On the results page, we get exact max profit ₹10,481.25, max loss ₹4,518.75, breakevens 23,660.25 and 24,339.75, and net credit ₹10,481.25. Below is the Recharts payoff chart showing both the expiry payoff and the Black–Scholes today curve. Moving the IV shift or days-forward sliders calls `/analysis` with `persist: false` and updates the blue today curve live. Below are per-leg IVs and signed position Greeks, and clicking **Explain this strategy** generates a beginner-friendly summary constrained to only the engine's numbers."

---

## 1:30 – 4:30 | Pricing & Payoff Engine Walkthrough

**Screen:** Editor open to `api/src/engine/`.

- **1:30 – 2:00 | `time.ts`:**
  > "The entire engine is pure TypeScript with zero Nest or DB imports. In `time.ts`, `expiryInstant` sets expiry to 15:30 IST (`+05:30`). `parseSnapshotTime` treats strings without an offset as IST, and `yearsToExpiry` divides calendar milliseconds by `365 * 86,400,000`. If the snapshot is at or after expiry, it throws `EngineError('SNAPSHOT_AT_OR_AFTER_EXPIRY')`, which maps to HTTP 422—and is also checked during CSV upload."

- **2:00 – 2:30 | `bs.ts`:**
  > "`bs.ts` implements European Black–Scholes with no dividends and `r` from config (default 6.5%). `bsGreeks` returns per-unit Greeks: delta (`N(d1)` for calls, `N(d1) - 1` for puts), gamma, theta divided by 365 for calendar-day decay, and vega divided by 100 for 1 IV point. In `analyse.ts`, each leg multiplies these by `(+1 for BUY, -1 for SELL) * lots * lotSize`."

- **2:30 – 3:10 | `iv.ts`:**
  > "In `iv.ts`, `impliedVol` solves for implied volatility from LTP. Instead of bare Newton–Raphson—which can overshoot to negative sigma or diverge on flat wings—I use safeguarded Newton–Raphson inside a bisection bracket `[1e-4, 5]` (0.01% to 500%). Because option price is strictly increasing in volatility, shrinking the bracket guarantees convergence. Impossible prices—zero, below discounted intrinsic, above max, no time value—never crash; they return a status like `BELOW_INTRINSIC`, and `analyse.ts` excludes that leg from Greeks and shows a warning."

- **3:10 – 4:30 | `payoff.ts` & Hand-Calculated Bull Call Spread:**
  > "In `payoff.ts`, `payoffSummary` does NOT sample a grid to find max profit, max loss, or breakevens. An expiry payoff is piecewise linear with kinks only at strikes. So we evaluate `expiryPnl` at `S = 0` and each unique strike. Above the highest strike, all puts are worthless and the slope equals `rightSlope`—the net signed call quantity. If `rightSlope > 0`, max profit is `'Unlimited'`; if `rightSlope < 0`, max loss is `'Unlimited'`. Breakevens are exact linear zero crossings on each segment plus the final ray."
  > "For example, our README hand-calculates a 1-lot NIFTY bull call spread (lot size 75): BUY 24000 CE at ₹200 and SELL 24200 CE at ₹100. Net debit is 100 × 75 = ₹7,500, which is also max loss when `S <= 24000`. Above 24200, spread width is 200 minus 100 cost = 100 × 75 = ₹7,500 max profit. Breakeven is 24000 + 100 = 24,100. Our `engine.spec.ts` asserts these exact numbers."

---

## 4:30 – 6:15 | Part B Code Review & Live Test

**Screen:** `review/src/original.ts`, `review/src/review.spec.ts`, and terminal.

- **4:30 – 5:20 | Explaining the #1 Mistake:**
  > "In Part B, the most dangerous bug is in `buildPositions`—line 24 of the assignment snippet, line 34 of `review/src/original.ts`: `pos.avgPrice = (pos.avgPrice + f.price) / 2`. When a position opens from `qty === 0`, `avgPrice` starts at `0`, so the very first fill gets averaged with zero—halving the cost basis on every single new position. And because line 39 also has the wrong sign for closing short trades, the errors compound."
  > "Take a losing trade: SELL 1 lot NIFTY at ₹100, buy it back at ₹110, lot size 75. The trader lost ₹750 plus ₹47.50 charges = **-₹797.50**. The buggy code sets average price to 50, computes `(110 - 50) * 75 = +4,500`, subtracts ₹40 charges, and shows **+₹4,460 profit** on a losing day."

- **5:20 – 6:15 | Running the Tests:**
  - In terminal inside `review/`:
    1. Run `npm run test:original` -> point out 13 failures, especially `Expected: 100, Received: 50` and `Expected: -750, Received: 4500`.
    2. Run `npm test` -> point out all 14 tests passing on `fixed.ts`.
  > "That wraps up OptionLens, the engine math, and the Part B review. Thanks for watching."
