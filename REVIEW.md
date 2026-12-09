# REVIEW.md: Part B

Code under review: `review/src/original.ts` (verbatim copy; line numbers below refer to it).
Corrected version: `review/src/fixed.ts`. Tests: `review/src/review.spec.ts`.

```bash
cd review && npm install
npm test                # corrected code: 14 passed
npm run test:original   # original code: 13 of 14 fail
```

## 1. What the code is trying to do

A broker sends the day's **fills**: each one says "bought/sold N lots of this option at this price at this time". The desk wants three things out of them:

1. **Positions.** For each option contract: how many units are we long (+) or short (−), and at what average price did we get in?
2. **P&L.** *Realised* is profit already locked in by closing (part of) a position. *Unrealised* is profit or loss on what is still open, marked at the latest traded price (LTP). Realised + unrealised, minus costs, is the day's result.
3. **Charges.** Brokerage and taxes, so the trader sees what they really made.

`buildPositions` walks the fills in order and keeps, per contract, a quantity, an average price and a realised P&L. `dayPnl` adds up realised, marks open positions to LTP, adds up charges and returns four whole-rupee numbers. One lot is a fixed number of units (lot size), so quantity = lots × lot size, and a rupee P&L = price difference × quantity.

## 2. Problems found

| # | Line | What is wrong | Why (options terms) | What the trader sees |
|---|------|---------------|---------------------|----------------------|
| 1 | 24 | New position's cost is `(0 + price) / 2`: the first fill is **averaged with the empty initial value**, so cost basis is half the price. Same line re-opens a flat position against a stale average. | Cost basis of a new position is simply the fill price. | A bought option at ₹100 with LTP ₹100 shows **+₹3,750 unrealised** (should be 0). Every position, from its first fill, is mispriced by `price/2 × quantity`. |
| 2 | 24 | Adding to a position uses a plain mean of old average and new price, **ignoring quantity**. | Average cost is quantity-weighted: 75 @100 plus 225 @200 is 175, not 150. | Wrong break-even on any scaled-in position; realised and unrealised both drift. |
| 3 | 29 | Realised P&L is always `(sell − buy)` = `(price − avg) × qty`. For a **short** position being bought back the sign must flip. | Selling options is the main business of many desks. Short at 100, cover at 110 is a **loss** of 10 per unit. | **Losses on short trades show as profits** (and profits as losses). |
| 4 | 12, 19 | One hard-coded `LOT_SIZE = 75` for everything, although the sample symbols include BANKNIFTY. | Lot size is per index, and the exchange revises it. It must come from the instrument master. | Quantity, and so every rupee figure and the risk, is wrong for all non-NIFTY contracts. A trader sizing risk off it is misled by the ratio of the lot sizes. |
| 5 | 28–30 | A fill that is **bigger than the open position** (long 1 lot, sell 2 lots) closes the position and flips it to short, but the code leaves the old average price on the new short remainder. | The extra lot is a new short opened at *this* fill's price. | After a flip, unrealised P&L on the new position is computed from the old position's price. Wrong sign or size of the open P&L. |
| 6 | 47 | Charge turnover is `price × lots`, missing the lot size. | Turnover is premium × quantity (units), not lots. | Taxes are understated by about 75×. Net P&L looks better than it is. |
| 7 | 48–49 | STT is charged on **every** fill; it applies to the **sell** side of options premium. Brokerage is charged per fill although the rule is per order (the feed has no order id, so this is an assumption). Exchange transaction fees, SEBI fee, stamp duty on buys and GST are missing entirely. | Charges are asymmetric by side and have more components than this. | Charges are wrong in size and shape; for scalpers, whose edge is small, the sign of the day can be wrong. |
| 8 | 44 | `ltp[p.symbol]` can be `undefined` (symbol typo, feed gap): the result is `NaN`. It also computes `NaN × 0` for **closed** positions. | A closed position has no mark-to-market. A missing price must be flagged, not computed. | `NaN` for unrealised and total, or a blank dashboard, from one missing quote. |
| 9 | 18, 46 | Fills are processed in **array order**, never sorted by `time`; `time` strings are not parsed; duplicate fills (broker reconnect replay, same `id`) are double-counted. | Average-cost P&L depends on the order of execution. `+05:30` and `Z` strings do not sort as text. | Wrong realised P&L when the feed is out of order. A replayed fill doubles a position. |
| 10 | 53–56 | `Math.round` on each part separately, to whole rupees, and `total` rounded on its own. | Premiums are paise-level; small charges round to ₹0. | Realised + unrealised − charges can differ from the shown total by ₹1, and small costs vanish. |
| 11 | whole file | No input validation (zero, negative or fractional lots, bad price). No trading-date filter: "day" P&L is computed over whatever fills it is given, with carried positions marked against the average price, not the previous close. Positions held to expiry are marked at LTP rather than settled at intrinsic value. | Day P&L means "since yesterday's close"; expiry settlement is cash at intrinsic value. | Day P&L is not really the day's; expiry-day numbers drift. (Design gaps; not covered by the tests.) |

### Concrete example from running the original
SELL 1 lot @100, BUY it back @110 (NIFTY, lot 75), LTP 110. This is a **losing** trade.

| | Original | Correct |
|---|---|---|
| Realised | **+4,500** | −750 |
| Unrealised | 0 | 0 |
| Charges | 40 | 47.50 |
| **Total** | **+4,460** | **−797.50** |

A trader reading this screen thinks they made ₹4,460 on a day they lost ₹797.50. Problems 1 and 3 compound here (cost basis 50, then the wrong sign). I also ran the original on a single missing quote: `{ unrealised: NaN, total: NaN }`.

## 3. Ranking: most to least dangerous

1. **#1, cost basis halved on the first fill (line 24).**
2. **#3, realised P&L sign on short closes (line 29).**
3. **#4, hard-coded lot size.**
4. **#5, flip through zero.**
5. **#2, unweighted average.**
6. **#6 / #7, charges.**
7. **#9, ordering, time parsing, duplicates.**
8. **#8, missing LTP → NaN.**
9. **#10, rounding.**
10. **#11, scope and design gaps.**

**Why #1 is at the top.** It is not an edge case: **every position is wrong from its very first fill**, so there is no clean day to compare against. The error is large (`price/2 × quantity`, thousands of rupees for one lot), it is **silent** (the output is a plausible number, so nothing looks broken), and it contaminates both unrealised P&L and, through the average price, realised P&L as well. A flat buy shows a profit of ₹3,750 out of nothing. Errors #3, #4 and #5 need a particular situation (a short, a non-NIFTY symbol, an oversized fill). #1 happens on the first trade of the day.

A fair counter-argument is that #3 is worse *per affected trade* because it flips the sign of a loss, and short options are common. I rank #1 first because it affects every trade, but #3 is a close second and I would fix both before anything ships.

## 4. A unit test that catches the most dangerous problem

```ts
it('a single buy at 100 has avg price 100 and no unrealised P&L when LTP is 100', () => {
  const SYM = 'NIFTY 29DEC 24000 CE';
  const fills = [{ id: 'f1', symbol: SYM, side: 'BUY' as const, lots: 1, price: 100, time: '2026-12-01T09:20:00+05:30' }];
  expect(buildPositions(fills).get(SYM)!.avgPrice).toBe(100);   // original returns 50
  expect(dayPnl(fills, { [SYM]: 100 }).unrealised).toBe(0);     // original returns 3750
});
```

It lives in `review/src/review.spec.ts` ("MOST DANGEROUS") and fails on the original (avg 50, unrealised 3,750). The file also has tests for #2, #3, #4, #5, #6/#7, #8, #9 and #10. Honest note: the rounding test (#10) is a property check that passes on the original by luck, so it does not prove that bug; and #11 is not covered by tests.

## 5. Did I use AI, and did it find everything?

Yes. I used AI assistance (Claude and Antigravity/Gemini) to accelerate the initial review and build the verification test suite, then verified every finding by reading `review/src/original.ts` line by line and executing `review/src/review.spec.ts` against both the original and fixed implementations (`14 passed` on `fixed.ts`; `13 of 14 failed` on `original.ts`, confirming the exact `+4,460` vs `-797.50`, `NaN`, and `avgPrice = 50` numbers by execution).

**Did it find everything? Not provably.** Things I relied on or could not prove exhaustively:
- The STT rate (`0.1%` illustrative, matching the original constant), sell-side STT applicability, per-fill brokerage assumption (since the `Fill` type has no `orderId`), and missing Indian statutory charges (exchange transaction fees, SEBI turnover fee, stamp duty, GST) come from standard Indian F&O domain rules rather than a broker contract note.
- Real lot sizes change by exchange circular; the tests use a fixture `BANKNIFTY = 30` to prove the lookup isn't hard-coded to `75`.
- Problem #11 (no trading-date filter, carried-forward positions, expiry cash settlement) is a scope/design gap that `fixed.ts` intentionally leaves out rather than guessing desk rules.
- `fixed.ts` implements weighted-average-cost accounting; a desk using FIFO would see different realised vs unrealised splits on partial closes.
- Note on line numbers: the table above matches the line numbers in the assignment snippet; in `review/src/original.ts` (formatted with Prettier), line 24 corresponds to line 34, line 29 to line 39, line 44 to line 54, and line 47 to line 57.
