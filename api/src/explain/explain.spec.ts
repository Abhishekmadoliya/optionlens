import { AnalysisResult, Leg } from '../engine';
import { findInventedNumbers, toFacts } from './explain.service';
import { MockExplainService } from './mock.provider';

const SAMPLE_LEGS: Leg[] = [
  { side: 'BUY', type: 'PE', strike: 23600, lots: 1 },
  { side: 'SELL', type: 'PE', strike: 23800, lots: 1 },
  { side: 'SELL', type: 'CE', strike: 24200, lots: 1 },
  { side: 'BUY', type: 'CE', strike: 24400, lots: 1 },
];

const SAMPLE_RESULT: AnalysisResult = {
  symbol: 'NIFTY',
  expiry: '2026-12-29',
  spot: 24000,
  lotSize: 75,
  yearsToExpiry: 21.229 / 365,
  rate: 0.065,
  legs: [
    {
      leg: SAMPLE_LEGS[0],
      entryPrice: 40.5,
      iv: 0.16,
      ivStatus: 'OK',
      greeks: { delta: -8.1, gamma: 0.01, theta: 20, vega: -10 },
    },
    {
      leg: SAMPLE_LEGS[1],
      entryPrice: 95.25,
      iv: 0.15,
      ivStatus: 'OK',
      greeks: { delta: 15.2, gamma: -0.02, theta: -40, vega: 18 },
    },
    {
      leg: SAMPLE_LEGS[2],
      entryPrice: 110.5,
      iv: 0.14,
      ivStatus: 'OK',
      greeks: { delta: -16.1, gamma: -0.02, theta: -45, vega: 19 },
    },
    {
      leg: SAMPLE_LEGS[3],
      entryPrice: 25.5,
      iv: 0.15,
      ivStatus: 'OK',
      greeks: { delta: 7.5, gamma: 0.01, theta: 18, vega: -9 },
    },
  ],
  netGreeks: { delta: -1.5, gamma: -0.02, theta: 47, vega: -18 },
  greeksComplete: true,
  netPremium: 10481.25,
  maxProfit: 10481.25,
  maxLoss: 4518.75,
  breakevens: [23660.25, 24339.75],
  curve: [],
  warnings: [],
  scenario: { ivShift: 0, daysForward: 0 },
};

describe('explain post-check', () => {
  it('accepts formatted numbers present in FACTS and unit phrases', () => {
    const facts = toFacts({ legs: SAMPLE_LEGS, result: SAMPLE_RESULT });
    const text =
      'You stay between 23,660.25 and 24,339.75 until 2026-12-29. Max profit is ₹10,481.25 and max loss is ₹4,518.75. Rising volatility hurts by ₹18 per 1-point rise.';
    expect(findInventedNumbers(text, facts)).toEqual([]);
  });

  it('flags invented or differently rounded numbers', () => {
    const facts = toFacts({ legs: SAMPLE_LEGS, result: SAMPLE_RESULT });
    const text = 'You could make ₹10,481 or risk 500 points if spot hits 24,500.';
    expect(findInventedNumbers(text, facts)).toEqual([10481, 500, 24500]);
  });

  it('MockExplainService output passes the numeric post-check', async () => {
    const mock = new MockExplainService();
    const text = await mock.explain({ legs: SAMPLE_LEGS, result: SAMPLE_RESULT });
    const facts = toFacts({ legs: SAMPLE_LEGS, result: SAMPLE_RESULT });
    expect(findInventedNumbers(text, facts)).toEqual([]);
  });
});
