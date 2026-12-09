'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import PayoffChart from '@/components/PayoffChart';
import { api, ApiError } from '@/lib/api';
import { inr, limit, num } from '@/lib/format';
import { AnalysisResponse } from '@/lib/types';
import { useRequireAuth } from '@/lib/useRequireAuth';

const IV_MSG: Record<string, string> = {
  BELOW_INTRINSIC: 'Price below intrinsic value',
  NO_TIME_VALUE: 'No time value',
  ABOVE_MAX: 'Price above theoretical maximum',
  NO_CONVERGENCE: 'Solver did not converge',
  ZERO_PRICE: 'Zero price',
};

export default function ResultsPage() {
  const ready = useRequireAuth();
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [view, setView] = useState<AnalysisResponse['result'] | null>(null);
  const [error, setError] = useState('');
  const [ivShift, setIvShift] = useState(0);
  const [days, setDays] = useState(0);
  const [explain, setExplain] = useState<{
    provider: string;
    text: string;
    fallback?: boolean;
  } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!ready) return;
    api<AnalysisResponse>(`/analysis/${id}`)
      .then((d) => {
        setData(d);
        setView(d.result);
      })
      .catch((e: ApiError) => setError(e.message));
  }, [ready, id]);

  // "What-if" sliders: recompute server-side (debounced), discard stale responses.
  useEffect(() => {
    if (!data) return;
    if (ivShift === 0 && days === 0) {
      setView(data.result);
      return;
    }
    const mine = ++seq.current;
    const t = setTimeout(() => {
      api<AnalysisResponse>('/analysis', {
        body: {
          chainId: data.chainId,
          legs: data.legs,
          ivShift,
          daysForward: days,
          persist: false,
        },
      })
        .then((r) => {
          if (mine === seq.current) setView(r.result);
        })
        .catch((e: ApiError) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [ivShift, days, data]);

  async function runExplain() {
    setExplaining(true);
    setError('');
    try {
      setExplain(await api('/explain', { body: { resultId: id } }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Explain failed');
    } finally {
      setExplaining(false);
    }
  }

  if (!ready) return null;
  if (error && !data)
    return (
      <div className="err" role="alert">
        {error} <Link href="/">Back</Link>
      </div>
    );
  if (!data || !view) return <p className="muted">Loading results…</p>;

  const r = data.result;
  const maxDays = Math.floor(r.yearsToExpiry * 365);
  const g = r.netGreeks;

  return (
    <>
      <p>
        <Link href={`/builder?chain=${data.chainId}`}>← Back to builder</Link>
      </p>
      <h1>{r.symbol} strategy</h1>
      <p className="sub">
        Expiry {r.expiry} 15:30 IST · {(r.yearsToExpiry * 365).toFixed(2)} days left · risk-free
        rate {(r.rate * 100).toFixed(2)}%
      </p>

      {r.warnings.map((w, i) => (
        <div key={i} className="err warn" role="status">
          {w}
        </div>
      ))}
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}

      <div className="panel grid">
        <div className="stat">
          <div className="k">Max profit</div>
          <div className="v pos">{limit(r.maxProfit)}</div>
        </div>
        <div className="stat">
          <div className="k">Max loss</div>
          <div className="v neg">{limit(r.maxLoss)}</div>
        </div>
        <div className="stat">
          <div className="k">Breakeven{r.breakevens.length === 1 ? '' : 's'}</div>
          <div className="v">
            {r.breakevens.length ? r.breakevens.map((b) => num(b)).join(' · ') : 'None'}
          </div>
        </div>
        <div className="stat">
          <div className="k">{r.netPremium >= 0 ? 'Net credit' : 'Net debit'}</div>
          <div className="v">{inr(Math.abs(r.netPremium), 2)}</div>
        </div>
      </div>

      <div className="panel">
        <h2>Profit and loss</h2>
        <PayoffChart curve={view.curve} spot={r.spot} breakevens={r.breakevens} />
        <div className="grid" style={{ marginTop: 12 }}>
          <div>
            <label htmlFor="iv">
              IV shift: {ivShift > 0 ? '+' : ''}
              {ivShift} pts
            </label>
            <input
              id="iv"
              type="range"
              min={-10}
              max={10}
              step={1}
              value={ivShift}
              onChange={(e) => setIvShift(Number(e.target.value))}
              disabled={!r.greeksComplete}
            />
          </div>
          <div>
            <label htmlFor="dy">Days forward: {days}</label>
            <input
              id="dy"
              type="range"
              min={0}
              max={maxDays}
              step={1}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              disabled={!r.greeksComplete}
            />
          </div>
        </div>
        <p className="small muted">
          The blue line moves with the sliders. The black line (expiry payoff) does not change.
        </p>
      </div>

      <div className="panel">
        <h2>Legs</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Leg</th>
                <th>Lots</th>
                <th>Entry</th>
                <th>IV</th>
                <th>Delta</th>
                <th>Gamma</th>
                <th>Theta/day</th>
                <th>Vega/pt</th>
              </tr>
            </thead>
            <tbody>
              {r.legs.map((l, i) => (
                <tr key={i}>
                  <td>
                    {l.leg.side} {l.leg.strike} {l.leg.type}
                  </td>
                  <td>{l.leg.lots}</td>
                  <td>{num(l.entryPrice)}</td>
                  <td>
                    {l.iv === null ? (
                      <span className="tag" title={l.ivStatus}>
                        {IV_MSG[l.ivStatus] ?? 'No IV'}
                      </span>
                    ) : (
                      `${(l.iv * 100).toFixed(2)}%`
                    )}
                  </td>
                  {l.greeks ? (
                    <>
                      <td>{num(l.greeks.delta, 2)}</td>
                      <td>{num(l.greeks.gamma, 4)}</td>
                      <td>{num(l.greeks.theta)}</td>
                      <td>{num(l.greeks.vega)}</td>
                    </>
                  ) : (
                    <td colSpan={4} className="muted">
                      n/a
                    </td>
                  )}
                </tr>
              ))}
              <tr>
                <td>
                  <strong>Net{r.greeksComplete ? '' : ' (partial)'}</strong>
                </td>
                <td />
                <td />
                <td />
                <td>
                  <strong>{num(g.delta, 2)}</strong>
                </td>
                <td>
                  <strong>{num(g.gamma, 4)}</strong>
                </td>
                <td>
                  <strong>{num(g.theta)}</strong>
                </td>
                <td>
                  <strong>{num(g.vega)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Greeks are for the whole position: signed for buys and sells, times lots × lot size. Theta
          is ₹ per calendar day; vega is ₹ per 1 IV point.
        </p>
      </div>

      <div className="panel">
        <h2>Explain this strategy</h2>
        <button onClick={() => void runExplain()} disabled={explaining}>
          {explaining ? 'Explaining…' : 'Explain this strategy'}
        </button>
        {explain && (
          <>
            <p className="small muted" style={{ marginTop: 12 }}>
              Source:{' '}
              <span className="tag">
                {explain.provider}
                {explain.fallback ? ' (fallback)' : ''}
              </span>
            </p>
            <div className="explain">{explain.text}</div>
          </>
        )}
      </div>
    </>
  );
}
