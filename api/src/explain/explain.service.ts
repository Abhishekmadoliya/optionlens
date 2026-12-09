import { AnalysisResult, Leg } from '../engine';

export interface ExplainInput {
  legs: Leg[];
  result: AnalysisResult;
}

/** Anything that can turn engine numbers into a beginner-friendly explanation. */
export interface ExplainService {
  readonly name: 'mock' | 'llm';
  explain(input: ExplainInput): Promise<string>;
}

export const EXPLAIN_SERVICE = Symbol('EXPLAIN_SERVICE');

/** The only numbers a model is allowed to see. Curve points and raw internals are left out on purpose. */
export function toFacts(input: ExplainInput) {
  const { legs, result: r } = input;
  return {
    underlying: r.symbol,
    expiry: r.expiry,
    spot: r.spot,
    lotSize: r.lotSize,
    legs: r.legs.map((l, i) => ({
      action: legs[i].side,
      type: legs[i].type === 'CE' ? 'CALL' : 'PUT',
      strike: legs[i].strike,
      lots: legs[i].lots,
      premiumPerUnit: l.entryPrice,
      impliedVolPercent: l.iv === null ? null : Math.round(l.iv * 10000) / 100,
    })),
    netPremiumRupees: r.netPremium, // positive = credit received, negative = debit paid
    netPremiumMeaning:
      r.netPremium >= 0
        ? 'NET CREDIT (money received up front)'
        : 'NET DEBIT (money paid up front)',
    maxProfitRupees: r.maxProfit,
    maxLossRupees: r.maxLoss,
    breakevens: r.breakevens,
    netGreeks: r.netGreeks,
    greeksComplete: r.greeksComplete,
  };
}

function collectNumbers(val: unknown, out: Set<number>): void {
  if (typeof val === 'number' && Number.isFinite(val)) {
    out.add(val);
    out.add(Math.abs(val));
    return;
  }
  if (typeof val === 'string') {
    for (const m of val.matchAll(/\d+(?:\.\d+)?/g)) {
      const n = Number(m[0]);
      if (Number.isFinite(n)) out.add(n);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectNumbers(item, out);
    return;
  }
  if (val && typeof val === 'object') {
    for (const v of Object.values(val)) collectNumbers(v, out);
  }
}

/** Returns numbers present in LLM output that do not appear in FACTS. */
export function findInventedNumbers(text: string, facts: unknown): number[] {
  const allowed = new Set<number>();
  collectNumbers(facts, allowed);
  const allowedList = [...allowed];
  const invented: number[] = [];

  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0];
    const end = (m.index ?? 0) + raw.length;
    const after = text.slice(end);
    // Allow "1 point" / "1-point" / "1 day" unit phrases referenced in the system prompt.
    if (raw === '1' && /^(?:\s|-)?(?:point|day)\b/i.test(after)) continue;

    const n = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    const ok = allowedList.some((a) => Math.abs(a - n) < 1e-6);
    if (!ok) invented.push(n);
  }
  return invented;
}
