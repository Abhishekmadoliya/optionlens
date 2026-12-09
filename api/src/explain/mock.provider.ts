import { ExplainInput, ExplainService, toFacts } from './explain.service';

const inr = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Deterministic, offline explainer. Builds the text only from the numbers in the engine result. */
export class MockExplainService implements ExplainService {
  readonly name = 'mock' as const;

  async explain(input: ExplainInput): Promise<string> {
    const f = toFacts(input);
    const legsText = f.legs
      .map((l) =>
        l.action === 'BUY'
          ? `you BUY ${l.lots} lot(s) of the ${l.strike} ${l.type} at ₹${l.premiumPerUnit} (you pay, and you own the right)`
          : `you SELL ${l.lots} lot(s) of the ${l.strike} ${l.type} at ₹${l.premiumPerUnit} (you collect the premium, and you must pay out if it goes against you)`,
      )
      .join('; ');
    const credit = f.netPremiumRupees >= 0;
    const g = f.netGreeks;
    const be = f.breakevens;

    let bet: string;
    if (be.length >= 2 && credit) {
      bet = `that ${f.underlying} stays between about ${be[0]} and ${be[be.length - 1]} until expiry on ${f.expiry}, because the strategy keeps its profit inside that zone`;
    } else if (be.length >= 2) {
      bet = `that ${f.underlying} moves far enough away from ${be[0]}–${be[be.length - 1]} before expiry; it needs a big move in either direction`;
    } else if (g.delta > 0) {
      bet = `that ${f.underlying} finishes higher, above the breakeven of ${be[0] ?? 'the entry cost'} (the position gains when the index rises)`;
    } else if (g.delta < 0) {
      bet = `that ${f.underlying} finishes lower, below the breakeven of ${be[0] ?? 'the entry cost'} (the position gains when the index falls)`;
    } else {
      bet = `on a specific range for ${f.underlying} at expiry`;
    }

    const worst =
      f.maxLossRupees === 'Unlimited'
        ? 'The loss has no upper limit. If the market moves sharply against you, losses keep growing.'
        : `The most you can lose is ${inr(f.maxLossRupees)}.`;
    const best =
      f.maxProfitRupees === 'Unlimited'
        ? 'The profit has no upper limit.'
        : `The most you can make is ${inr(f.maxProfitRupees)}.`;

    const time = !f.greeksComplete
      ? 'Some Greeks are unavailable for this chain, so the effect of time and volatility cannot be shown.'
      : [
          g.theta >= 0
            ? `Time passing helps you: the position gains about ${inr(g.theta)} per day from time decay, all else equal.`
            : `Time passing hurts you: the position loses about ${inr(g.theta)} per day from time decay, all else equal.`,
          g.vega >= 0
            ? `Rising implied volatility helps: about ${inr(g.vega)} gained per 1-point rise.`
            : `Rising implied volatility hurts: about ${inr(g.vega)} lost per 1-point rise.`,
        ].join(' ');

    return [
      `What you are betting on: ${legsText}. Overall this is a net ${credit ? 'credit' : 'debit'} of ${inr(f.netPremiumRupees)}, so you are betting ${bet}.`,
      `Best case: ${best}`,
      `Worst case: ${worst}`,
      be.length
        ? `Breakeven${be.length > 1 ? 's' : ''} at expiry: ${be.join(' and ')}.`
        : 'There is no breakeven price for this combination.',
      time,
      'This is an educational explanation, not investment advice.',
    ].join('\n\n');
  }
}
