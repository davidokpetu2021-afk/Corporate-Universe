import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ApiError,
  api,
  getAdminToken,
  setAdminToken,
  type AdminPlayerSummary,
  type AdminPlayersResponse,
  type AdminStorageResponse,
} from "../lib/api";
import { naira, shortDate } from "../lib/format";
import { Collapse } from "../components/Bits";

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function titleCase(value: string): string {
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const DORMANT_DAYS = 7;
const DORMANT_MS = DORMANT_DAYS * 86400000;

/** A save is dormant when it was never seen or has been idle for 7 days. */
function isDormant(player: AdminPlayerSummary): boolean {
  const seen = player.game?.lastSeenAt;
  if (!seen) return true;
  return Date.now() - Date.parse(seen) > DORMANT_MS;
}

function PlayerCard({ player, onDelete }: { player: AdminPlayerSummary; onDelete: (id: string) => Promise<void> }) {
  const char = player.character;
  const active = char?.status === "Active";
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <article className="card admin-player">
      <div className="row between admin-player-head">
        <div className="col" style={{ gap: 2, minWidth: 0 }}>
          <strong className="admin-player-name">{player.displayName}</strong>
          <span className="small muted">
            {char ? `${char.name}, ${char.age}` : "No character yet"} · joined {shortDate(player.createdAt)}
          </span>
        </div>
        <div className="row" style={{ gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {!player.hasPassword ? <span className="pill warn">No password</span> : null}
          <span className={`pill ${active ? "good" : char ? "warn" : ""}`.trim()}>{char?.status ?? "No character"}</span>
        </div>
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

      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
        {confirmDelete ? (
          <>
            <span className="small muted" style={{ flex: "1 1 100%" }}>
              Delete this profile and all of its game data? This cannot be undone.
            </span>
            <button
              className="btn btn-sm btn-ghost"
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </button>
            <button
              className="btn btn-sm btn-danger"
              type="button"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                await onDelete(player.id);
                setDeleting(false);
              }}
            >
              {deleting ? "Deleting…" : "Confirm delete"}
            </button>
          </>
        ) : (
          <button className="btn btn-sm btn-ghost" type="button" onClick={() => setConfirmDelete(true)}>
            Delete profile
          </button>
        )}
      </div>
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
  const [saveFilter, setSaveFilter] = useState<"all" | "dormant" | "nopassword" | "both">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [pendingRecovery, setPendingRecovery] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [storage, setStorage] = useState<AdminStorageResponse | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<{ name: string; ok: boolean; text: string } | null>(null);

  const loadPlayers = useCallback(async (token: string): Promise<boolean> => {
    try {
      const result = await api.adminPlayers(token);
      setData(result);
      setError(null);
      api
        .adminStorage(token)
        .then((info) => setStorage(info))
        .catch(() => setStorage(null));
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

  const check = async (name: string) => {
    const token = getAdminToken();
    if (!token) return;
    setChecking(name);
    setError(null);
    setStorageNotice(null);
    setCheckResult(null);
    try {
      const result = await api.adminCheckBackup(token, name);
      setCheckResult({
        name,
        ok: true,
        text: `Backup is healthy: ${result.tables} tables, ${result.players} player${result.players === 1 ? "" : "s"}, ${result.saves} save${result.saves === 1 ? "" : "s"}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && /sign|expired|required/i.test(err.message)) {
        setAdminToken("");
        setData(null);
        setHasPassword(true);
      }
      setCheckResult({ name, ok: false, text: err instanceof Error ? err.message : "Could not check the backup." });
    } finally {
      setChecking(null);
    }
  };

  const restore = async (name: string) => {
    const token = getAdminToken();
    if (!token) return;
    setRefreshing(true);
    setError(null);
    setStorageNotice(null);
    setCheckResult(null);
    try {
      await api.adminRestoreBackup(token, name);
      setConfirmRestore(null);
      await loadPlayers(token);
      setStorageNotice("Backup restored. Player data now matches that copy.");
    } catch (err) {
      if (err instanceof ApiError && /sign|expired|required/i.test(err.message)) {
        setAdminToken("");
        setData(null);
        setHasPassword(true);
      }
      setError(err instanceof Error ? err.message : "Could not restore the backup.");
    } finally {
      setRefreshing(false);
    }
  };

  const removePlayer = async (playerId: string) => {
    const token = getAdminToken();
    if (!token) return;
    setError(null);
    try {
      await api.adminDeletePlayer(token, playerId);
      await loadPlayers(token);
    } catch (err) {
      if (err instanceof ApiError && /sign|expired|required/i.test(err.message)) {
        setAdminToken("");
        setData(null);
        setHasPassword(true);
      }
      setError(err instanceof Error ? err.message : "Could not delete that profile.");
    }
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
    setStorage(null);
    setPassword("");
    setConfirm("");
    setQuery("");
    setError(null);
    setStorageNotice(null);
  };

  const filterCounts = useMemo(() => {
    const players = data?.players ?? [];
    const dormant = players.filter(isDormant).length;
    const noPassword = players.filter((p) => !p.hasPassword).length;
    const both = players.filter((p) => isDormant(p) && !p.hasPassword).length;
    return { all: players.length, dormant, nopassword: noPassword, both };
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.players.filter((player) => {
      if (saveFilter === "dormant" && !isDormant(player)) return false;
      if (saveFilter === "nopassword" && player.hasPassword) return false;
      if (saveFilter === "both" && !(isDormant(player) && !player.hasPassword)) return false;
      if (!needle) return true;
      return [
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
        .includes(needle);
    });
  }, [data, query, saveFilter]);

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
            {storage ? (
              <div className="card col" style={{ gap: 8 }}>
                <div className="row between">
                  <span className="section-label">Database</span>
                  <span className="small muted">
                    {storage.backupCount} backup{storage.backupCount === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="row between small">
                  <span className="muted">Database size</span>
                  <span className="mono">{formatBytes(storage.databaseBytes)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Last backup</span>
                  <span>{formatWhen(storage.lastBackupAt)}</span>
                </div>
                {storage.stale ? (
                  <div className="banner bad" role="status">
                    {storage.backupCount === 0
                      ? "Warning: no backup file exists yet."
                      : "Warning: the newest backup is older than two days."}
                  </div>
                ) : null}
                {storageNotice ? (
                  <span className="small" style={{ color: "var(--good)" }}>
                    {storageNotice}
                  </span>
                ) : null}
                {storage.backups.length === 0 ? (
                  <span className="small muted">No backup files yet.</span>
                ) : (
                  <Collapse title="Backup files" summary={`${storage.backups.length}`}>
                    <div className="list">
                      {storage.backups.map((backup) => (
                        <div key={backup.name} className="list-item" style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}>
                          <div className="row between small" style={{ flexWrap: "wrap", gap: 6 }}>
                            <span className="mono" style={{ overflowWrap: "anywhere" }}>
                              {backup.name.replace(/^corporate-universe-|\.db$/g, "")}
                            </span>
                            <span className="muted">
                              {formatWhen(backup.createdAt)} · {formatBytes(backup.bytes)}
                            </span>
                          </div>
                          {confirmRestore === backup.name ? (
                            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                              <span className="small muted" style={{ flex: "1 1 100%" }}>
                                Restore this copy? Current data is replaced. A backup of the current data is saved first.
                              </span>
                              <button
                                className="btn btn-sm btn-ghost"
                                type="button"
                                onClick={() => setConfirmRestore(null)}
                              >
                                Cancel
                              </button>
                              <button
                                className="btn btn-sm btn-danger"
                                type="button"
                                disabled={refreshing}
                                onClick={() => void restore(backup.name)}
                              >
                                Confirm restore
                              </button>
                            </div>
                          ) : (
                            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                              <button
                                className="btn btn-sm btn-ghost"
                                type="button"
                                disabled={refreshing || checking === backup.name}
                                onClick={() => void check(backup.name)}
                              >
                                {checking === backup.name ? "Checking…" : "Check"}
                              </button>
                              <button
                                className="btn btn-sm"
                                type="button"
                                disabled={refreshing}
                                onClick={() => {
                                  setStorageNotice(null);
                                  setCheckResult(null);
                                  setConfirmRestore(backup.name);
                                }}
                              >
                                Restore
                              </button>
                            </div>
                          )}
                          {checkResult?.name === backup.name ? (
                            <span className="small" style={{ color: checkResult.ok ? "var(--good)" : "var(--bad)" }}>
                              {checkResult.text}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </Collapse>
                )}
              </div>
            ) : null}
            {data.build ? (
              <Collapse title="Build details" summary={data.build.worldId}>
                <div className="row between small">
                  <span className="muted">AI chat</span>
                  <span className={`pill ${data.build.aiAvailable ? "good" : ""}`.trim()}>
                    {data.build.aiAvailable ? "on" : "off"}
                  </span>
                </div>
                <div className="row between small">
                  <span className="muted">Main model</span>
                  <span className="mono">{data.build.aiModels.primary}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Fallback models</span>
                  <span className="mono">
                    {data.build.aiModels.fallbacks?.length ? data.build.aiModels.fallbacks.join(", ") : "none"}
                  </span>
                </div>
                <div className="row between small">
                  <span className="muted">World</span>
                  <span className="mono">{data.build.worldId}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Save version</span>
                  <span className="mono">{data.build.saveVersion}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Time scale</span>
                  <span className="mono">
                    {data.build.timeScale} · {data.build.realHoursPerGameDay}h real per game day
                  </span>
                </div>
                <div className="col" style={{ gap: 4, marginTop: 8 }}>
                  <span className="section-label">Build status</span>
                  {[
                    "Server save and player keys",
                    "Character creation and attributes",
                    "Time, salary, rent, notifications",
                    "Relationships and scripted messages",
                    "AI conversations with memory",
                    "Applications, interviews, offers",
                    "Work tasks and performance reviews",
                    "Markets, deals, boardroom",
                  ].map((label) => (
                    <div key={label} className="row between small">
                      <span className="muted">{label}</span>
                      <span className="pill good">done</span>
                    </div>
                  ))}
                </div>
              </Collapse>
            ) : null}
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <select
                className="input"
                style={{ flex: "1 1 190px" }}
                value={saveFilter}
                onChange={(e) => setSaveFilter(e.target.value as typeof saveFilter)}
                aria-label="Filter players by save state"
              >
                <option value="all">All players ({filterCounts.all})</option>
                <option value="dormant">Dormant {DORMANT_DAYS}+ days ({filterCounts.dormant})</option>
                <option value="nopassword">No password ({filterCounts.nopassword})</option>
                <option value="both">Dormant and no password ({filterCounts.both})</option>
              </select>
              <input
                type="search"
                style={{ flex: "1 1 190px" }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a player, job, business or place"
                aria-label="Search players"
              />
            </div>
            {filtered.length === 0 ? (
              <div className="card muted">
                {data.players.length === 0 ? "No players have started yet." : "No player matches this search."}
              </div>
            ) : (
              <div className="col" style={{ gap: 10 }}>
                {filtered.map((player) => (
                  <PlayerCard key={player.id} player={player} onDelete={removePlayer} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
