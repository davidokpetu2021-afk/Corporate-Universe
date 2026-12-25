import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { naira } from "../lib/format";
import { ledgerCsv } from "../lib/ledgerCsv";
import { BackLink, Card, Empty, PageHead } from "../components/Bits";
import type { LedgerEntry } from "../types";

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export default function LedgerScreen() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState("all");
  const [type, setType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .ledger()
      .then((result) => {
        if (!alive) return;
        setEntries(result.transactions);
        setError(null);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Could not load the ledger.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const accounts = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of entries) map.set(entry.account_id, entry.account_label);
    return Array.from(map.entries());
  }, [entries]);

  const types = useMemo(() => Array.from(new Set(entries.map((entry) => entry.type))).sort(), [entries]);

  const shown = useMemo(
    () =>
      entries.filter((entry) => {
        if (account !== "all" && entry.account_id !== account) return false;
        if (type !== "all" && entry.type !== type) return false;
        const day = String(entry.timestamp).slice(0, 10);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      }),
    [entries, account, type, from, to],
  );

  const hasFilters = account !== "all" || type !== "all" || Boolean(from) || Boolean(to);

  const downloadCsv = () => {
    if (shown.length === 0) return;
    const blob = new Blob([ledgerCsv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page">
      <BackLink to="/finance">Finance</BackLink>
      <PageHead
        title="Ledger"
        sub={`${shown.length} of ${entries.length} posted entries`}
        right={
          <button className="btn btn-sm btn-ghost" type="button" disabled={loading || shown.length === 0} onClick={downloadCsv}>
            Download CSV
          </button>
        }
      />

      {loading ? (
        <div className="center-load">
          <div className="spinner" />
          <span>Loading ledger…</span>
        </div>
      ) : error ? (
        <Empty>{error}</Empty>
      ) : (
        <>
          <Card>
            <span className="section-label">Filters</span>
            <div className="col" style={{ gap: 8 }}>
              <label className="field">
                <span className="field-label">Account</span>
                <select className="input" value={account} onChange={(e) => setAccount(e.target.value)}>
                  <option value="all">All accounts</option>
                  {accounts.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Type</span>
                <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="all">All types</option>
                  {types.map((item) => (
                    <option key={item} value={item}>
                      {item.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">From date</span>
                <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">To date</span>
                <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              {hasFilters ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setAccount("all");
                    setType("all");
                    setFrom("");
                    setTo("");
                  }}
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </Card>

          {shown.length === 0 ? (
            <Empty>{entries.length === 0 ? "No posted transactions yet." : "No entries match these filters."}</Empty>
          ) : (
            <div className="list">
              {shown.map((entry) => (
                <div key={entry.id} className="list-item">
                  <div className="grow col" style={{ minWidth: 0 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5, overflowWrap: "anywhere" }}>{entry.description}</span>
                    <span className="small muted" style={{ overflowWrap: "anywhere" }}>
                      {formatDay(entry.timestamp)} · {entry.type.replace(/_/g, " ")} · {entry.account_label}
                    </span>
                    <span className="small muted">
                      Balance after: <span className="mono">{naira(entry.balance_after)}</span>
                    </span>
                  </div>
                  <span
                    className={`mono small ${entry.amount >= 0 ? "amount-pos" : "amount-neg"}`}
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {entry.amount >= 0 ? "+" : ""}
                    {naira(entry.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
