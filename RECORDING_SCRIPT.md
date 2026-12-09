# Screen Recording Script (5–7 Minutes, English)

Target length: **~6 minutes** (keep under 7:00). Speak naturally at a steady pace. Have these open before pressing record:
1. Live app (`https://optionlens-zeta.vercel.app`)
2. VS Code with `api/src/engine/`, `review/src/original.ts`, and `review/src/fixed.ts`
3. Terminal inside `review/`

---

## 0:00 – 1:30 | Live App Demo

**Screen:** Browser on `https://optionlens-zeta.vercel.app/login`.

- **0:00 – 0:20 (Login):**
  > "Hi, I'm Abhishek, and this is my walkthrough of OptionLens, an options strategy analyser built with Next.js, NestJS, PostgreSQL, and MongoDB. I'll start by logging in with the demo account."
  - Click **Log in**.

- **0:20 – 0:45 (CSV Upload):**
  > "On the dashboard, we upload an option chain CSV along with spot price, lot size, and snapshot time. If any row has a bad price, bid above ask, or duplicate strike and type, the backend rejects it and shows the exact line numbers that failed. Here I'll upload the sample NIFTY chain with spot 24,000, lot size 75, and snapshot time 2026-12-08 10:00 IST."
  - Select `sample/nifty_chain.csv`, click **Upload**, then click **Build strategy**.

- **0:45 – 1:30 (Builder & Results):**
  > "In the strategy builder, you can add 1 to 4 legs manually or use a preset. Let's pick **Iron condor**, save it, and click **Analyse**."
  > "On the results page, we see the exact numbers: max profit ₹10,481.25, max loss ₹4,518.75, and breakevens at 23,660.25 and 24,339.75. The chart plots the expiry payoff in black and today's theoretical P&L in blue. Moving the IV shift or days-forward sliders updates the blue curve live without saving extra copies. Below that is the legs table with each leg's IV and Greeks, and clicking **Explain this strategy** gives a beginner-friendly summary from Gemini that only uses the numbers computed by our engine."

---

## 1:30 – 4:15 | Pricing & Payoff Engine Walkthrough

**Screen:** VS Code open to `api/src/engine/`.

- **1:30 – 2:00 | `time.ts` (What it does):**
  > "All pricing and payoff math lives in `api/src/engine` as pure TypeScript with no database or framework code. First, `time.ts` calculates time to expiry. Index options expire at 15:30 IST, so `yearsToExpiry` takes the snapshot time—treating strings without an offset as IST—and divides the remaining milliseconds by 365 days. If the snapshot is already at or past expiry, it rejects it cleanly."

- **2:00 – 2:35 | `bs.ts` (What it does):**
  > "Next, `bs.ts` implements standard European Black–Scholes with no dividends and a configurable risk-free rate of 6.5%. `bsPrice` returns the fair option value, and `bsGreeks` returns delta, gamma, daily theta divided by 365, and vega per 1-point move in IV. In `analyse.ts`, each leg multiplies these by `+1` for BUY or `-1` for SELL, times lots times lot size, then sums them into net Greeks."

- **2:35 – 3:15 | `iv.ts` (What it does):**
  > "In `iv.ts`, `impliedVol` finds the implied volatility from each leg's market price. Instead of plain Newton–Raphson, which can overshoot or fail on flat regions, it keeps Newton steps inside a bisection bracket from 0.01% to 500%. And if an option price is impossible—like zero or below intrinsic value—it never crashes; it marks that leg with a status and skips it from Greeks with a warning."

- **3:15 – 4:15 | `payoff.ts` & Hand Check (What it does):**
  > "Finally, `payoff.ts` calculates max profit, max loss, and breakevens **exactly** instead of guessing from chart points. Because an expiry payoff is straight lines between strikes, `payoffSummary` evaluates P&L at zero and at every strike, then checks the net call quantity above the highest strike. If that slope is positive, profit is `'Unlimited'`; if negative, loss is `'Unlimited'`. Breakevens are simply the exact zero crossings of each straight line."
  > "To sanity-check this by hand in our README: take a 1-lot bull call spread, lot size 75—buy 24000 call at ₹200, sell 24200 call at ₹100. Net debit is 100 times 75 = ₹7,500, which is your max loss. Above 24200 the spread pays 200 minus 100 cost, so max profit is also ₹7,500, and breakeven is 24000 plus 100 = 24,100. Our unit tests verify these exact numbers."

---

## 4:15 – 6:00 | Part B Code Review (Simple Walkthrough)

**Screen:** `review/src/original.ts`, then `review/src/fixed.ts`, then terminal in `review/`.

- **4:15 – 4:35 | What this function does:**
  > "For Part B, we reviewed an AI-written script with two functions: `buildPositions` and `dayPnl`. What they are supposed to do is take a broker's list of buy and sell fills for the day, calculate each contract's open quantity and average entry price, track realised and unrealised P&L, subtract brokerage and taxes, and return the day's net P&L."

- **4:35 – 5:15 | What the issue was:**
  > "The biggest issue is right inside `buildPositions` when opening or adding to a position: `pos.avgPrice = (pos.avgPrice + f.price) / 2`. When a trade starts from zero, `avgPrice` is `0`—so it averages the first fill price with zero, cutting the entry price in half on every new trade. On top of that, when closing a trade, the realised P&L formula always assumed a long position, so closing a losing short trade actually showed up as a profit."
  > "For example, if you sell 1 lot at ₹100 and buy it back at ₹110, you actually lost ₹750 plus ₹47.50 in charges, so **-₹797.50**. Because of those two bugs, the original code halves the entry price to 50, flips the sign, and tells the trader they made **+₹4,460** on a losing day."

- **5:15 – 6:00 | How it's fixed now & Test Verification:**
  > "In `fixed.ts`, here is how it's fixed now: when opening from zero, `avgPrice` is set directly to the fill price; when adding to a position, it uses a quantity-weighted average; when closing, realised P&L respects whether the position was long or short; and if a trade flips from long to short, the leftover quantity starts fresh at the new fill price. We also sort fills by timestamp, deduplicate by fill ID, look up each symbol's lot size, and only charge STT on sell turnover."
  - In terminal inside `review/`:
    1. Run `npm run test:original` → point out the failure (`Expected: 100, Received: 50` and `Expected: -750, Received: 4500`).
    2. Run `npm test` → show all **14 tests passing** on `fixed.ts`.
  > "As you can see, the test suite catches the bugs on the original file and passes all 14 checks on the fixed version. Thanks for watching."
