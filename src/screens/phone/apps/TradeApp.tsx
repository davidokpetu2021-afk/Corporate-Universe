import { useMemo, useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { naira } from "../../../lib/format";
import { Sparkline, OWNERSHIP_COLORS } from "./shared";

export function TradeApp() {
  const state = useGameState();
  const { trade, busy, error } = useGame();
  const [ticker, setTicker] = useState(state.market[0]?.ticker ?? "MER");
  const [quantity, setQuantity] = useState("10");
  const [notice, setNotice] = useState<string | null>(null);
  const quote = state.market.find((m) => m.ticker === ticker) ?? state.market[0];
  const qty = Math.floor(Number(quantity));
  const cost = quote ? quote.price * (Number.isFinite(qty) ? qty : 0) : 0;
  const personal = state.accounts.find((a) => a.kind === "personal");
  const holding = state.holdings.find((h) => h.ticker === ticker);
  const ownershipColors = OWNERSHIP_COLORS;

  const indexQuote = state.market.find((m) => m.ticker === "LEK") ?? state.market[0];
  const gainers = state.market.filter((m) => m.change > 0).length;
  const losers = state.market.filter((m) => m.change < 0).length;
  const breadth = state.market.length ? Math.round((gainers / state.market.length) * 100) : 0;
  const totalVolume = state.market.reduce((sum, m) => sum + m.volume, 0);
  const portfolioGain = state.holdings.reduce((sum, h) => sum + h.gain, 0);

  const allocation = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of state.holdings) {
      const q = state.market.find((m) => m.ticker === h.ticker);
      const sector = q?.sector ?? "Other";
      map.set(sector, (map.get(sector) ?? 0) + h.value);
    }
    const rows = Array.from(map.entries()).map(([sector, value]) => ({ sector, value }));
    const total = rows.reduce((sum, r) => sum + r.value, 0) || 1;
    return rows
      .map((r) => ({ ...r, pct: (r.value / total) * 100 }))
      .sort((a, b) => b.value - a.value);
  }, [state.holdings, state.market]);

  const sectorMix = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of state.market) map.set(m.sector, (map.get(m.sector) ?? 0) + m.marketCap);
    const rows = Array.from(map.entries()).map(([sector, cap]) => ({ sector, cap }));
    const max = Math.max(...rows.map((r) => r.cap), 1);
    return rows.map((r) => ({ ...r, pct: (r.cap / max) * 100 })).sort((a, b) => b.cap - a.cap);
  }, [state.market]);

  const formatVolume = (value: number) =>
    value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}m` : value >= 1_000 ? `${Math.round(value / 1_000)}k` : String(value);

  const send = async (side: "buy" | "sell") => {
    setNotice(null);
    if (!Number.isFinite(qty) || qty < 1) return;
    const message = await trade(ticker, side, qty);
    if (message) setNotice(message);
  };

  const setQuickQty = (value: number) => setQuantity(String(value));

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Your portfolio</span>
        <div className="row between" style={{ alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 22, fontWeight: 700 }}>{naira(state.portfolioValue)}</span>
          <span className={`small ${portfolioGain >= 0 ? "amount-pos" : "amount-neg"}`}>
            {portfolioGain >= 0 ? "+" : ""}{naira(portfolioGain)}
          </span>
        </div>
        <span className="small muted">
          {state.holdings.length} position{state.holdings.length === 1 ? "" : "s"} · cash {naira(personal?.balance ?? 0)}
        </span>
        {allocation.length > 0 ? (
          <div className="col" style={{ gap: 4, marginTop: 4 }}>
            <div className="mix-bar">
              {allocation.map((row, i) => (
                <div key={row.sector} style={{ width: `${row.pct}%`, background: OWNERSHIP_COLORS[i % OWNERSHIP_COLORS.length] }} />
              ))}
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {allocation.map((row, i) => (
                <span key={row.sector} className="small muted">
                  <span className="legend-dot" style={{ background: OWNERSHIP_COLORS[i % OWNERSHIP_COLORS.length], display: "inline-block", marginRight: 4 }} />
                  {row.sector} {Math.round(row.pct)}%
                </span>
              ))}
            </div>
          </div>
        ) : (
          <span className="small muted">Buy a position to see your sector mix.</span>
        )}
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Card>
        <span className="section-label">Market pulse</span>
        <div className="row between" style={{ gap: 8 }}>
          <div className="col" style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{indexQuote?.ticker} · {indexQuote?.name}</span>
            <span className="small muted">Lekota Index</span>
          </div>
          <div className="col" style={{ alignItems: "flex-end" }}>
            <span className="mono">{naira(indexQuote?.price ?? 0)}</span>
            <span className={`small ${indexQuote && indexQuote.change >= 0 ? "amount-pos" : "amount-neg"}`}>
              {indexQuote && indexQuote.change >= 0 ? "+" : ""}{naira(indexQuote?.change ?? 0)}
            </span>
          </div>
        </div>
        <div className="row between small" style={{ gap: 8, flexWrap: "wrap" }}>
          <span className="muted">Advancers {gainers}</span>
          <span className="muted">Decliners {losers}</span>
          <span className="muted">Volume {formatVolume(totalVolume)}</span>
        </div>
        <div className="mix-bar" style={{ height: 8 }}>
          <div style={{ width: `${breadth}%`, background: "var(--good)" }} />
          <div style={{ width: `${100 - breadth}%`, background: "var(--bad)" }} />
        </div>
        <span className="small muted">{breadth}% of listed stocks are up today.</span>
      </Card>

      <Card>
        <span className="section-label">Pick a stock</span>
        <select className="input" value={ticker} onChange={(e) => setTicker(e.target.value)} aria-label="Pick a stock">
          {state.market.map((m) => (
            <option key={m.ticker} value={m.ticker}>
              {m.ticker} · {m.name}
            </option>
          ))}
        </select>
      </Card>
      {quote ? (
        <Card>
          <span className="section-label">Selected company · {quote.ticker}</span>
          <div className="row between" style={{ gap: 8 }}>
            <div className="col" style={{ minWidth: 0 }}>
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{quote.name}</span>
              <span className="small muted">{quote.sector} · {quote.hq}</span>
            </div>
            <div className="col" style={{ alignItems: "flex-end" }}>
              <span className="mono">{naira(quote.price)}</span>
              <span className={`small ${quote.change >= 0 ? "amount-pos" : "amount-neg"}`}>
                {quote.change >= 0 ? "+" : ""}{naira(quote.change)} · {quote.changePct >= 0 ? "+" : ""}{quote.changePct}%
              </span>
            </div>
          </div>
          <Sparkline values={quote.history} />
          <div className="trade-stat-grid">
            <div className="trade-stat">
              <span className="trade-stat-label">Market cap</span>
              <span className="trade-stat-value">{naira(quote.marketCap, true)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Volume</span>
              <span className="trade-stat-value">{formatVolume(quote.volume)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Day range</span>
              <span className="trade-stat-value">{naira(quote.dayLow)}–{naira(quote.dayHigh)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Dividend</span>
              <span className="trade-stat-value">{quote.dividendYield}%</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Prev. close</span>
              <span className="trade-stat-value">{naira(quote.prevClose)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Staff</span>
              <span className="trade-stat-value">{quote.employees ? quote.employees.toLocaleString("en-NG") : "—"}</span>
            </div>
          </div>
          <span className="section-label">Investor mix</span>
          <div className="mix-bar" style={{ height: 12 }}>
            {quote.ownership.map((o, i) => (
              <div key={o.label} style={{ width: `${o.pct}%`, background: ownershipColors[i % ownershipColors.length] }} />
            ))}
          </div>
          <div className="legend-grid">
            {quote.ownership.map((o, i) => (
              <div key={o.label} className="row small" style={{ gap: 6 }}>
                <span className="legend-dot" style={{ background: ownershipColors[i % ownershipColors.length] }} />
                <span className="muted">{o.label}</span>
                <span className="mono" style={{ marginLeft: "auto" }}>{o.pct}%</span>
              </div>
            ))}
          </div>
          {quote.employees > 0 ? (
            <span className="small muted">{quote.employees.toLocaleString("en-NG")} staff in {quote.hq}.</span>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <span className="section-label">Order · {quote?.name}</span>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {[10, 50, 100, 500].map((value) => (
            <button key={value} type="button" className="chip" onClick={() => setQuickQty(value)}>
              {value}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          <input
            className="input"
            type="number"
            min={1}
            max={500}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-label="Share quantity"
            style={{ flex: "1 1 auto", minWidth: 0 }}
          />
          <span className="mono small" style={{ alignSelf: "center", whiteSpace: "nowrap", flexShrink: 0 }}>{naira(cost)}</span>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn btn-accent grow" disabled={busy !== null || !quote || qty < 1} onClick={() => void send("buy")}>
            {busy === "trade" ? "…" : "Buy"}
          </button>
          <button className="btn grow" disabled={busy !== null || qty < 1 || !holding || holding.quantity < qty} onClick={() => void send("sell")}>
            Sell
          </button>
        </div>
        {holding ? (
          <span className="small muted">You hold {holding.quantity} shares · avg {naira(holding.avg_price)}.</span>
        ) : (
          <span className="small muted">No position yet.</span>
        )}
      </Card>

      <span className="section-label">Sector mix</span>
      <Card>
        {sectorMix.map((row) => (
          <div key={row.sector} style={{ padding: "4px 0" }}>
            <div className="row between small" style={{ marginBottom: 4 }}>
              <span className="muted">{row.sector}</span>
              <span className="mono">{naira(row.cap, true)}</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${row.pct}%` }} />
            </div>
          </div>
        ))}
      </Card>

      <span className="section-label">Holdings</span>
      {state.holdings.length === 0 ? <Empty>No shares yet. Buy a position below.</Empty> : null}
      {state.holdings.map((h) => (
        <Card key={h.id}>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{h.ticker} · {h.name}</span>
            <span className={`small ${h.gain >= 0 ? "amount-pos" : "amount-neg"}`}>{h.gain >= 0 ? "+" : ""}{naira(h.gain)}</span>
          </div>
          <div className="row between small">
            <span className="muted">{h.quantity} shares · avg {naira(h.avg_price)}</span>
            <span className="mono">{naira(h.price)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Value</span>
            <span className="mono">{naira(h.value)}</span>
          </div>
        </Card>
      ))}


    </div>
  );
}
