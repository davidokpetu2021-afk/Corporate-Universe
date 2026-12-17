import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, api, getAdminToken, setAdminToken, type AdminPlayerSummary, type AdminPlayersResponse } from "../lib/api";
import { naira, shortDate } from "../lib/format";

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function titleCase(value: string): string {
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function PlayerCard({ player }: { player: AdminPlayerSummary }) {
  const char = player.character;
  const active = char?.status === "Active";
  return (
    <article className="card admin-player">
      <div className="row between admin-player-head">
        <div className="col" style={{ gap: 2, minWidth: 0 }}>
          <strong className="admin-player-name">{player.displayName}</strong>
          <span className="small muted">
            {char ? `${char.name}, ${char.age}` : "No character yet"} · joined {shortDate(player.createdAt)}
          </span>
        </div>
        <span className={`pill ${active ? "good" : char ? "warn" : ""}`.trim()}>{char?.status ?? "No character"}</span>
      </div>

      <dl className="admin-facts">
        <div>
          <dt>Game</dt>
          <dd>
            {player.game
              ? `Day ${player.game.day} · ${player.game.now ? shortDate(player.game.now) : "No date"}`
              : "No save"}
            {player.game?.objective ? <span className="admin-note">{player.game.objective}</span> : null}
            <span className="admin-note">Last seen: {formatWhen(player.game?.lastSeenAt)}</span>
          </dd>
        </div>
        <div>
          <dt>Job</dt>
          <dd>
            {player.job
              ? `${player.job.role}${player.job.company ? ` at ${player.job.company}` : ""}`
              : "No job"}
            {player.job ? (
              <span className="admin-note">
                {naira(player.job.salary)} / month · {titleCase(player.job.status)}
                {player.job.department ? ` · ${player.job.department}` : ""}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>
            {char ? char.locationName || char.locationId : "Unknown"}
            {char ? (
              <span className="admin-note">
                Start: {titleCase(char.startPath)} · {titleCase(char.background)} · {titleCase(char.personality)}
              </span>
            ) : null}
            {char ? (
              <span className="admin-note">
                Energy {char.energy}% · Food {char.food}% · Water {char.hydration}% · XP {char.xp}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Home</dt>
          <dd>
            {player.home ? player.home.label : "No home on record"}
            {player.home ? (
              <span className="admin-note">
                {player.home.locationName} · {player.home.tenancy ?? titleCase(player.home.kind)}
                {player.home.monthlyRent > 0 ? ` · ${naira(player.home.monthlyRent)} / month` : ""} · {player.home.householdSize}{" "}
                in household
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Money</dt>
          <dd>
            {naira(player.accounts.wallet)} wallet
            <span className="admin-note">
              All accounts: {naira(player.accounts.totalBalance)} ({player.accounts.count} account
              {player.accounts.count === 1 ? "" : "s"})
            </span>
          </dd>
        </div>
        <div>
          <dt>Business</dt>
          <dd>
            {player.companies.length > 0
              ? player.companies.map((company) => company.name).join(", ")
              : "No business owned"}
            {player.companies.length > 0 ? (
              <span className="admin-note">
                {player.companies
                  .map(
                    (company) =>
                      `${company.name}: ${naira(company.valuation, true)} value, ${naira(company.cash, true)} cash (${company.status})`,
                  )
                  .join(" · ")}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Assets</dt>
          <dd>
            {player.assets.count} asset{player.assets.count === 1 ? "" : "s"} · {naira(player.assets.value)}
            <span className="admin-note">
              Loans: {player.loans.active} active · {naira(player.loans.outstanding)} outstanding
            </span>
          </dd>
        </div>
        <div>
          <dt>Activity</dt>
          <dd>
            {player.activity.unreadNotifications} unread notice
            {player.activity.unreadNotifications === 1 ? "" : "s"}
            <span className="admin-note">
              {player.activity.contacts} contacts · {player.activity.messages} chat messages
            </span>
          </dd>
        </div>
      </dl>
    </article>
  );
}

export default function AdminScreen() {
  const [loading, setLoading] = useState(true);
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<AdminPlayersResponse | null>(null);
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [pendingRecovery, setPendingRecovery] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadPlayers = useCallback(async (token: string): Promise<boolean> => {
    try {
      const result = await api.adminPlayers(token);
      setData(result);
      setError(null);
      return true;
    } catch (err) {
      if (err instanceof ApiError && /sign|expired|required/i.test(err.message)) {
        setAdminToken("");
        setData(null);
        setHasPassword(true);
        return false;
      }
      setError(err instanceof Error ? err.message : "Could not load player summaries.");
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const status = await api.adminStatus();
        if (!alive) return;
        setHasPassword(status.hasPassword);
        const token = getAdminToken();
        if (status.hasPassword && token) await loadPlayers(token);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not reach the game server.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadPlayers]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (forgot) {
      if (!recoveryInput.trim()) {
        setError("Enter your recovery code.");
        return;
      }
      if (password.length < 6) {
        setError("Use at least 6 characters for the new password.");
        return;
      }
      if (password !== confirm) {
        setError("The two passwords do not match.");
        return;
      }
      setBusy(true);
      try {
        const result = await api.adminReset(recoveryInput, password);
        setAdminToken(result.token);
        setHasPassword(true);
        setForgot(false);
        setRecoveryInput("");
        setPassword("");
        setConfirm("");
        setCopied(false);
        setPendingRecovery(result.recoveryCode);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not reset the password.");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (hasPassword === false) {
      if (password.length < 6) {
        setError("Use at least 6 characters for the admin password.");
        return;
      }
      if (password !== confirm) {
        setError("The two passwords do not match.");
        return;
      }
    } else if (password.length === 0) {
      setError("Enter the admin password.");
      return;
    }
    setBusy(true);
    try {
      const result = hasPassword ? await api.adminLogin(password) : await api.adminSetup(password);
      setAdminToken(result.token);
      setHasPassword(true);
      setPassword("");
      setConfirm("");
      if (result.recoveryCode) {
        setCopied(false);
        setPendingRecovery(result.recoveryCode);
      } else {
        await loadPlayers(result.token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const acknowledgeRecovery = async () => {
    setPendingRecovery(null);
    setCopied(false);
    const token = getAdminToken();
    if (!token) return;
    setLoading(true);
    await loadPlayers(token);
    setLoading(false);
  };

  const copyRecovery = async () => {
    if (!pendingRecovery) return;
    try {
      await navigator.clipboard.writeText(pendingRecovery);
      setCopied(true);
    } catch {
      setError("Could not copy the code. Write it down by hand.");
    }
  };

  const regenerateRecovery = async () => {
    const token = getAdminToken();
    if (!token) return;
    setRefreshing(true);
    setError(null);
    try {
      const result = await api.adminRecovery(token);
      setData(null);
      setCopied(false);
      setPendingRecovery(result.recoveryCode);
    } catch (err) {
      if (err instanceof ApiError && /sign|expired|required/i.test(err.message)) {
        setAdminToken("");
        setData(null);
        setHasPassword(true);
      }
      setError(err instanceof Error ? err.message : "Could not create a new recovery code.");
    } finally {
      setRefreshing(false);
    }
  };

  const refresh = async () => {
    const token = getAdminToken();
    if (!token) return;
    setRefreshing(true);
    await loadPlayers(token);
    setRefreshing(false);
  };

  const lock = async () => {
    const token = getAdminToken();
    try {
      if (token) await api.adminLogout(token);
    } catch {
      // Leave the local session cleared even if the server is away.
    }
    setAdminToken("");
    setData(null);
    setPassword("");
    setConfirm("");
    setQuery("");
    setError(null);
  };

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return data.players;
    return data.players.filter((player) =>
      [
        player.displayName,
        player.character?.name ?? "",
        player.character?.locationName ?? "",
        player.job?.role ?? "",
        player.job?.company ?? "",
        player.home?.label ?? "",
        ...player.companies.map((c) => c.name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [data, query]);

  return (
    <div className="app-shell admin-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">CUNIVERSE ADMIN</span>
          <span className="brand-sub">
            {data ? `${data.totalPlayers} player${data.totalPlayers === 1 ? "" : "s"} in this world` : "Private access"}
          </span>
        </div>
        <Link className="btn btn-sm btn-ghost" to="/">
          Back to game
        </Link>
      </header>

      <main className="page admin-page">
        {loading ? (
          <div className="center-load">
            <div className="spinner" />
            <span>Checking admin access…</span>
          </div>
        ) : pendingRecovery ? (
          <>
            <div>
              <h1 className="page-title">Save your recovery code</h1>
              <p className="page-sub">
                If you forget the admin password, enter this code to set a new one. It is shown only once.
              </p>
            </div>
            <div className="card col admin-recovery">
              <code className="admin-recovery-code">{pendingRecovery}</code>
              <button className="btn btn-sm" type="button" onClick={() => void copyRecovery()}>
                {copied ? "Copied" : "Copy code"}
              </button>
            </div>
            {error ? <div className="banner bad">{error}</div> : null}
            <button className="btn btn-accent" type="button" onClick={() => void acknowledgeRecovery()}>
              I saved it — continue
            </button>
          </>
        ) : !data ? (
          <>
            <div>
              <h1 className="page-title">
                {forgot ? "Reset admin password" : hasPassword ? "Admin sign in" : "Set admin password"}
              </h1>
              <p className="page-sub">
                {forgot
                  ? "Enter your recovery code and choose a new admin password. Other admin sessions are closed."
                  : hasPassword
                    ? "Enter the admin password to read the summary of every player."
                    : "Choose a password. Anyone who knows it can see all player summaries."}
              </p>
            </div>
            <form className="card col admin-form" onSubmit={(e) => void submit(e)}>
              {forgot ? (
                <label className="field">
                  <span className="small muted">Recovery code</span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    autoFocus
                  />
                </label>
              ) : null}
              <label className="field">
                <span className="small muted">
                  {forgot ? "New admin password" : hasPassword ? "Admin password" : "New admin password"}
                </span>
                <input
                  type="password"
                  autoComplete={hasPassword && !forgot ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoFocus={!forgot}
                />
              </label>
              {hasPassword === false || forgot ? (
                <label className="field">
                  <span className="small muted">Confirm password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Type the password again"
                  />
                </label>
              ) : null}
              {error ? <div className="banner bad">{error}</div> : null}
              <button className="btn btn-accent" type="submit" disabled={busy}>
                {busy ? "Opening…" : forgot ? "Set new password" : hasPassword ? "Sign in" : "Set password and open"}
              </button>
              {forgot ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setForgot(false);
                    setError(null);
                    setRecoveryInput("");
                    setPassword("");
                    setConfirm("");
                  }}
                >
                  Back to sign in
                </button>
              ) : hasPassword ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setForgot(true);
                    setError(null);
                    setPassword("");
                    setConfirm("");
                  }}
                >
                  Forgot password? Use recovery code
                </button>
              ) : null}
            </form>
          </>
        ) : (
          <>
            <div className="row between admin-tools">
              <div>
                <h1 className="page-title">Players</h1>
                <p className="page-sub">
                  Updated {formatWhen(data.generatedAt)} · {filtered.length} of {data.totalPlayers} shown
                </p>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn btn-sm" type="button" onClick={() => void refresh()} disabled={refreshing}>
                  {refreshing ? "Loading…" : "Refresh"}
                </button>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => void regenerateRecovery()} disabled={refreshing}>
                  New recovery code
                </button>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => void lock()}>
                  Lock
                </button>
              </div>
            </div>
            {error ? <div className="banner bad">{error}</div> : null}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a player, job, business or place"
              aria-label="Search players"
            />
            {filtered.length === 0 ? (
              <div className="card muted">
                {data.players.length === 0 ? "No players have started yet." : "No player matches this search."}
              </div>
            ) : (
              <div className="col" style={{ gap: 10 }}>
                {filtered.map((player) => (
                  <PlayerCard key={player.id} player={player} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
