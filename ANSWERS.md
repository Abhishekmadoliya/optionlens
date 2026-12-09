# ANSWERS.md: Part C

## 1. System design

Compute Greeks **once per contract, not per user**. Two indices with about 200 strikes each, CE and PE, is roughly 800 contracts. Each second, one worker solves IV for each (warm-started from the previous IV, so Newton converges in one or two steps) and computes its Greeks. That is microseconds per contract, well within one core. A user's strategy is just 1–4 legs, so the per-user work is a lookup and a sum of `± lots × lotSize × greek`. Doing that for 2,000 users is cheap. The expensive mistake would be running the IV solver per user.

**Pushing:** a WebSocket (or SSE) gateway. An ingest service publishes one compact frame per symbol per second to Redis pub/sub. Gateways hold the latest frame, compute each connected user's net P&L and Greeks, and send only what changed. If a browser is slow, drop old frames and send the newest; never build a queue. Scale gateways horizontally.

**Cache:** the latest chain and per-contract IV and Greeks in Redis (a reconnecting client gets state at once); time to expiry, computed once per second; and each strategy's expiry-payoff geometry (breakevens, max profit and loss), because entry prices are fixed, so only the "today" curve and Greeks move. Write snapshots to Mongo every few seconds, not on every tick.

## 2. Problem solving

A 20% gap points to an **input** difference, not a bug in the formula. Likely causes, one per input:

- **Spot vs forward:** brokers usually price index options off the futures/forward, not spot. I use spot with r = 6.5% and no dividends.
- **IV:** the broker's IV may come from mid-price or its own smile, mine from a stale LTP. Illiquid strikes make LTP-based IV noisy, and the iron condor's wings are exactly that.
- **Time to expiry:** calendar vs trading days, the 15:30 cut-off, and a snapshot that is minutes or hours old (delta moves fast near expiry).
- **Rate and dividends** (small, but not zero).
- **Units and signs:** delta per unit vs per lot, lot size, a sold leg counted as positive, or the broker including a futures hedge or other open positions.

To find it: (1) compare **per-leg** deltas, not the net, since a net of offsetting legs magnifies small errors; (2) take the broker's displayed spot, IV and expiry for one leg and feed them into my pricer. If the delta now matches, the input was the cause; (3) if it still differs, check units and signs; (4) otherwise run a sensitivity table, nudging one input at a time, to see which change produces about 20%. Log the inputs with every result so this takes minutes.

## 3. Prompt engineering

**How the model is kept honest**

1. **It never computes.** The engine produces every number. The model receives only a compact `FACTS` object (no raw chain, no curve), rule 1 forbids inventing or re-rounding numbers, and `ExplainController` runs a deterministic `findInventedNumbers` post-check that falls back to `MockExplainService` if any number outside `FACTS` appears.
2. **Direction is pre-labelled.** Each leg carries `action: BUY|SELL`, and net premium carries `NET CREDIT` or `NET DEBIT`, with explicit ownership vs. obligation rules.
3. **No advice:** rule 5 bans recommendations and market predictions, enforcing a fixed beginner format at temperature `0.2`.

**A bad output I actually saw and how I fixed it:** On my first live Gemini (`gemini-3.5-flash-lite`) run, a **bull call spread** with capped `maxLossRupees: 7466.25` and `maxProfitRupees: 7533.75` produced: *"Worst case: The maximum loss is 7466.25 rupees, and it has no upper limit on risk or return beyond the defined outcomes."* The iron condor run also leaked camelCase JSON keys (`netPremiumRupees`, `maxProfitRupees`) into the prose. **Fix:** I tightened rule 4 to say *"ONLY say profit or loss has no upper limit when maxProfitRupees or maxLossRupees is literally the string 'Unlimited'. When a value is a finite number, state clearly that it is capped at that exact amount,"* added rule 8 forbidding JSON field names, and clarified rule 6 (`ONLY if greeksComplete is false`). Re-running all three strategies fixed both errors with zero invented numbers.

**The exact prompt** (`api/src/explain/prompt/explain.prompt.ts`, sent as `system_instruction`; user `input` is `FACTS:` JSON + `"Explain this strategy to a beginner following the rules."`):

```text
You explain option strategies to complete beginners.

You receive a JSON object called FACTS. It was computed by a trusted engine.

HARD RULES
1. Use ONLY numbers that appear in FACTS. Never calculate, estimate, round differently, or invent a number. If you need a number that is not in FACTS, describe it in words instead.
2. Direction comes from "action": BUY means the trader paid premium and owns the option. SELL means the trader received premium and is obliged to honour the option if it is exercised against them. Never describe a SELL leg as if the trader owns the right.
3. "netPremiumRupees" > 0 is a credit (money received); < 0 is a debit (money paid). Say which one it is.
4. ONLY say profit or loss has no upper limit when maxProfitRupees or maxLossRupees is literally the string "Unlimited". When a value is a finite number, state clearly that it is capped at that exact amount.
5. Give NO investment advice. Do not say or imply the trader should or should not place this trade. Do not predict the market. Describe what the strategy does, not whether it is a good idea.
6. ONLY if greeksComplete is false, say that some Greeks are unavailable and do not discuss them; when greeksComplete is true, do not mention unavailable Greeks.
7. Units: theta is rupees per calendar day for the whole position, vega is rupees per 1 point change in implied volatility for the whole position, delta is the position's rupee-per-point sensitivity expressed in underlying units.
8. Write in plain English for beginners. Never print internal JSON field names like netPremiumRupees, maxProfitRupees, maxLossRupees, or greeksComplete.

FORMAT (plain text, no markdown tables, under 220 words):
- What the trader is betting on
- Best case
- Worst case
- Breakevens
- How time passing affects it (theta)
- How volatility changes affect it (vega)
Finish with exactly: "This is an educational explanation, not investment advice."
```

## 4. Research: the volatility smile

**What it is.** If Black–Scholes were right, every option on the same underlying and expiry would have the same implied volatility. In real markets they don't: IV changes with strike. Plotted, it looks like a smile (high at both ends) or, for equity indices, mostly a **skew**: out-of-the-money puts carry the highest IV because buyers pay up for crash protection and returns have fatter tails than a normal distribution. Studies of NSE Nifty options also report a smile pattern, partly explained by skewness and kurtosis in returns.

**Why one IV is wrong.** Using the at-the-money IV for every strike underprices the wings (especially OTM puts) and overprices the rich ones. Wrong prices mean wrong breakevens on the "today" curve. Greeks are wrong too: delta, gamma and vega all depend on the IV you plug in, so a far-OTM put's delta would be off, and net Greeks of a condor with wings would be misleading.

**What OptionLens does.** It already solves IV **per leg, at that leg's own strike**, from its own LTP, so today's prices and Greeks are consistent with the market. The weakness is the scenario: when spot moves, each leg keeps its IV (sticky-strike), and the slider shifts all IVs in parallel. Next steps: draw the smile for the uploaded chain, interpolate IV across strikes for what-if spots, flag illiquid strikes by wide bid–ask, and never use one flat IV.

Sources: [Volatility smile (Wikipedia)](https://en.wikipedia.org/wiki/Volatility_smile) · [Volatility smile in NSE Nifty index options (MPRA)](https://mpra.ub.uni-muenchen.de/6329/1/MPRA_paper_6329.pdf) · [Implied volatility and skew (CME Group)](https://www.cmegroup.com/education/articles-and-reports/implied-volatility)

## 5. Explaining to a non-expert

It's like running an insurance company with no limit on claims. Most weeks you collect a small payment and nothing happens, which is why it "wins 80% of the time". But in the other weeks the market can jump in a single day, and you owe money that grows with every point it moves. There is no ceiling on the loss, and your broker will demand extra money quickly.

Do the sums. Win ₹1,000 in eight weeks: +₹8,000. Lose ₹10,000 in each of the other two: −₹20,000. You are down ₹12,000 even though you "won 80% of the time". One bad week can wipe out years of small wins.

What matters is not how often you win, but how much you lose when you lose. If you still want to try, first put a cap on the loss, and only risk money you could lose completely.

