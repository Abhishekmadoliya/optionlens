# AI_USAGE.md

AI coding assistants (Claude and Antigravity / Gemini) were used during development, testing, and code review. Every piece of pricing math, test expectation, and Part B bug claim was verified by hand calculation and local test execution.

## Most Useful Prompts

1. **Pure-TypeScript Engine Architecture & Exact Payoff:**
   > "Design the `api/src/engine/` module in strict TypeScript with zero NestJS or database imports: 15:30 IST / 365 time-to-expiry, safeguarded Newton–Raphson + bisection IV solver that returns a status instead of throwing, Black–Scholes Greeks scaled by signed lots × lot size, and exact piecewise-linear payoff/breakevens/Unlimited detection without reading from a sampled grid."
   - **Why it helped:** Kept all quantitative logic cleanly isolated and unit-testable against hand calculations and finite differences.

2. **Row-Level CSV Validation & Sample Chain Generation:**
   > "Write a pure CSV parser/validator for `symbol,expiry,strike,type,ltp,bid,ask,oi` that collects every failing row (bid > ask, negative prices, duplicate strike+type, mixed symbol/expiry) with 1-based line numbers instead of failing on the first error, plus a script to generate a realistic NIFTY chain with a volatility smile."
   - **Why it helped:** Produced clean 400 error payloads rendered directly in a table on the dashboard.

3. **Part B Verification Suite (`review/src/review.spec.ts`):**
   > "Write Jest tests proving every bug found in the Part B fills/P&L snippet so the suite fails against `original.ts` and passes against `fixed.ts`."
   - **Why it helped:** Caught coincidence passes and forced each bug claim to be backed by an executable test.

4. **Grounded LLM Explainer & Numeric Post-Check:**
   > "Keep the LLM explanation prompt in its own file, pass only a compact `FACTS` JSON object (no raw chain), forbid investment advice, and add a deterministic post-check that rejects LLM outputs containing numbers not in `FACTS` and falls back to `MockExplainService`."
   - **Why it helped:** Enforced the assignment's strict no-hallucinated-numbers requirement in code as well as in the prompt.

## Where the AI Was Wrong (How I Noticed & Fixed It)

1. **Shell brace expansion under `/bin/sh` created files in the wrong directories:**
   - **What happened:** A scaffolding command using brace expansion ran under `/bin/sh` (which doesn't expand `{a,b}`), creating literal `{...}` directory names.
   - **How I noticed:** `cd` into the expected folder failed immediately.
   - **Fix:** Re-created the directories explicitly with `bash` and moved the files into the proper paths.

2. **Vulnerable Next.js version (`14.2.18`) pinned initially:**
   - **What happened:** The AI pinned `next@14.2.18` in `web/package.json`.
   - **How I noticed:** `npm install` flagged the pinned Next.js version with a known security vulnerability advisory.
   - **Fix:** Bumped `next` and `eslint-config-next` to `14.2.35` and re-verified `next lint` and `next build`.

3. **Tests in Part B (`review.spec.ts`) initially passed on `original.ts` by coincidence:**
   - **What happened:** Two tests in the first draft passed against the buggy `original.ts`—one re-open-after-close test used prices whose wrong `(50 + 50) / 2` average equaled `50`, and a rounding check happened to hold on integer inputs.
   - **How I noticed:** Running the test suite directly against `original.ts` (`TARGET=original jest`) showed those tests passing instead of failing.
   - **Fix:** Changed the re-open test prices (`100 -> 110 -> 60`, where `original.ts` gives `55` instead of `60`) so the stale-average bug is exposed, and documented honestly in `REVIEW.md` that the rounding test (#10) is a consistency property check rather than proof of the rounding bug.

4. **Windows-incompatible `test:original` npm script & smoke script type mismatch:**
   - **What happened:** `review/package.json` used POSIX-only `TARGET=original jest`, and an initial smoke script referenced `ivStatus` on a raw chain row instead of on `LegResult`.
   - **How I noticed:** TypeScript (`tsc --noEmit`) caught the `ivStatus` property error, and running `npm run test:original` on Windows PowerShell failed with `'TARGET' is not recognized`.
   - **Fix:** Fixed the property reference in the script and rewrote `test:original` using Node `child_process.spawnSync` with `env` so it runs identically on Windows and Linux.

5. **Prisma replaced by TypeORM during offline build verification:**
   - **What happened:** Early scaffolding assumed Prisma, whose query engine binaries could not be downloaded in the restricted build sandbox.
   - **How I noticed:** Planning offline verification showed `prisma generate` would block clean builds.
   - **Fix:** Switched to TypeORM with an explicit SQL migration (`1733650000000-Init.ts`, `migrationsRun: true`) so TypeScript checking and Docker startup work reliably with zero manual steps.
