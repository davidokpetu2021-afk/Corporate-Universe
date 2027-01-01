import { useRef, useState, type ChangeEvent } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Collapse, Meter, PageHead } from "../components/Bits";
import LekotaBriefing from "../components/LekotaBriefing";
import { fullDate } from "../lib/format";
import { getPlayerKey } from "../lib/api";
import { ATTRIBUTES } from "../types";

const LOOK_FACES = ["Round", "Angular", "Soft", "Long"];
const LOOK_HAIR = ["Short", "Fade", "Braids", "Locs", "Bald"];
const LOOK_SKIN = [
  { id: "deep", label: "Deep", swatch: "#4a2c1c" },
  { id: "dark", label: "Dark", swatch: "#6b3f24" },
  { id: "brown", label: "Brown", swatch: "#8d5a34" },
  { id: "tan", label: "Tan", swatch: "#b5794b" },
  { id: "light", label: "Light", swatch: "#d8a97e" },
  { id: "fair", label: "Fair", swatch: "#e8c6a4" },
];
const LOOK_ATTIRE = ["Business formal", "Smart casual", "Corporate minimal", "Creative"];
const LOOK_GENDERS = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
];

export default function ProfileScreen() {
  const state = useGameState();
  const { startNewGame, restoreSave, rotateRecoveryCode, setSavePassword, updateLook, config, busy } = useGame();
  const [lookGender, setLookGender] = useState(String(state.character.gender ?? "male").toLowerCase());
  const [lookFace, setLookFace] = useState(state.character.face);
  const [lookSkin, setLookSkin] = useState(String(state.character.skin_tone ?? "brown").toLowerCase());
  const [lookHair, setLookHair] = useState(state.character.hair);
  const [lookAttire, setLookAttire] = useState(state.character.attire);
  const [lookMessage, setLookMessage] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const saveLook = async () => {
    setLookMessage(null);
    const problem = await updateLook({
      gender: lookGender,
      face: lookFace,
      skinTone: lookSkin,
      hair: lookHair,
      attire: lookAttire,
    });
    setLookMessage(problem ?? "Your look is saved.");
  };
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [briefingOpen, setBriefingOpen] = useState(false);

  // The file holds the recovery code only. It opens the live save on the
  // server. It does not store a copy of the game data.
  const exportSave = () => {
    try {
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        recoveryCode: getPlayerKey(),
        save: { day: state.save.day, worldId: state.save.worldId, now: state.save.now },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cuniverse-save-day-${state.save.day}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failures.
    }
  };
  const importSave = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportMessage(null);
    setImportError(false);
    try {
      const parsed = JSON.parse(await file.text()) as { recoveryCode?: unknown };
      const code = typeof parsed.recoveryCode === "string" ? parsed.recoveryCode.trim() : "";
      if (!code) {
        setImportError(true);
        setImportMessage("This file has no recovery code. Download a new recovery file from Profile.");
        return;
      }
      const problem = await restoreSave(code);
      setImportError(Boolean(problem));
      setImportMessage(problem ?? "Live save opened from the file.");
    } catch {
      setImportError(true);
      setImportMessage("The file is not a valid recovery file.");
    }
  };
  const [confirm, setConfirm] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [recoveryActionMessage, setRecoveryActionMessage] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const submitPassword = async () => {
    setPasswordMessage(null);
    if (passwordInput.length < 6) {
      setPasswordMessage("Use at least 6 characters for the password.");
      return;
    }
    if (passwordInput !== passwordConfirm) {
      setPasswordMessage("The two passwords do not match.");
      return;
    }
    const problem = await setSavePassword(passwordInput);
    setPasswordMessage(problem ?? "Password set. Use your player name and password to sign in.");
    if (!problem) {
      setPasswordInput("");
      setPasswordConfirm("");
    }
  };
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const recoveryCode = getPlayerKey();
  const copyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopyMessage("Recovery code copied.");
    } catch {
      setCopyMessage("Select the code and copy it.");
    }
  };
  const useRecovery = async () => {
    setRecoveryMessage(null);
    const problem = await restoreSave(recoveryInput);
    if (problem) setRecoveryMessage(problem);
    else setRecoveryInput("");
  };
  const rotateRecovery = async () => {
    setConfirmRotate(false);
    setRecoveryActionMessage(null);
    const problem = await rotateRecoveryCode();
    setRecoveryActionMessage(problem ?? "Recovery code changed. Save the new code now.");
  };
  const c = state.character;
  const background = config?.backgrounds.find((b) => b.id === c.background);
  const personality = config?.personalities.find((p) => p.id === c.personality);
  const path = config?.startPaths.find((p) => p.id === c.start_path);
  const homeNb = config?.neighbourhoods?.find((n) => n.id === c.home_neighbourhood);

  return (
    <div className="page">
      <PageHead title="Profile" />

      <Card className="flat">
        <span className="section-label">Before Day 1</span>
        <span className="small muted">
          The two-page Lekota report on the city, your file and the people already connected to you. It includes a live update of your current marriage status and closest ties.
        </span>
        <button type="button" className="btn btn-sm btn-accent" onClick={() => setBriefingOpen(true)}>
          Read the Lekota brief
        </button>
      </Card>
      {briefingOpen ? <LekotaBriefing onClose={() => setBriefingOpen(false)} /> : null}

      <Card>
        <div className="row" style={{ gap: 12 }}>
          <Avatar
            name={`${c.first_name} ${c.surname}`}
            playerId={c.player_id}
            version={c.portrait_version ?? 1}
            size="lg"
          />
          <div className="col">
            <span style={{ fontWeight: 700, fontSize: 17 }}>
              {c.first_name} {c.surname}
            </span>
            <span className="small muted">
              {c.age} · {background?.name}
            </span>
            <span className="small" style={{ color: "var(--accent)" }}>
              {personality?.name} · {path?.name}
            </span>
          </div>
        </div>
        <hr className="hr" />
        <div className="row between small">
          <span className="muted">Appearance</span>
          <span>
            {c.face} face · {c.hair.toLowerCase()} hair · {c.skin_tone} tone
          </span>
        </div>
        <div className="row between small">
          <span className="muted">Attire</span>
          <span>{c.attire}</span>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <a
            className="btn btn-sm btn-ghost"
            href={`/api/portrait/player/${encodeURIComponent(c.player_id)}.svg`}
            download={`${c.first_name}-${c.surname}-portrait.svg`.replace(/\s+/g, "-")}
          >
            Download portrait
          </a>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={async () => {
              setShareMessage(null);
              const url = `${window.location.origin}/api/portrait/player/${encodeURIComponent(c.player_id)}.svg`;
              try {
                const res = await fetch(url);
                const blob = await res.blob();
                const file = new File([blob], `${c.first_name}-${c.surname}-portrait.svg`, { type: "image/svg+xml" });
                if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
                  await navigator.share({ files: [file], title: `${c.first_name} ${c.surname}` });
                  setShareMessage("Portrait shared.");
                  return;
                }
                if (typeof navigator.share === "function") {
                  await navigator.share({ title: `${c.first_name} ${c.surname}`, url });
                  return;
                }
                await navigator.clipboard.writeText(url);
                setShareMessage("Portrait link copied.");
              } catch {
                setShareMessage("Sharing is not available here. Use Download portrait.");
              }
            }}
          >
            Share portrait
          </button>
          {shareMessage ? <span className="small muted">{shareMessage}</span> : null}
        </div>
        <div className="row between small">
          <span className="muted">Home</span>
          <span>{homeNb?.name ?? "New Market Gardens"}</span>
        </div>
        <hr className="hr" />
        <Meter label="Energy" value={c.energy ?? 100} />
        <Meter label="Food" value={c.food ?? 100} tone="food" />
      </Card>

      <Collapse title="Edit appearance" summary="Face, hair, tone, attire">
        <div className="col" style={{ gap: 10 }}>
          <div className="field">
            <span className="field-label">Gender</span>
            <div className="chip-row">
              {LOOK_GENDERS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`chip ${lookGender === g.id ? "selected" : ""}`}
                  onClick={() => setLookGender(g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Face preset</span>
            <div className="chip-row">
              {LOOK_FACES.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`chip ${lookFace.toLowerCase() === f.toLowerCase() ? "selected" : ""}`}
                  onClick={() => setLookFace(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Skin tone</span>
            <div className="chip-row">
              {LOOK_SKIN.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`chip ${lookSkin === t.id ? "selected" : ""}`}
                  onClick={() => setLookSkin(t.id)}
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <span style={{ width: 12, height: 12, borderRadius: 4, background: t.swatch }} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Hair</span>
            <div className="chip-row">
              {LOOK_HAIR.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`chip ${lookHair.toLowerCase() === h.toLowerCase() ? "selected" : ""}`}
                  onClick={() => setLookHair(h)}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Clothing style</span>
            <div className="chip-row">
              {LOOK_ATTIRE.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`chip ${lookAttire.toLowerCase() === a.toLowerCase() ? "selected" : ""}`}
                  onClick={() => setLookAttire(a)}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-accent"
            disabled={busy !== null}
            onClick={() => void saveLook()}
          >
            {busy === "look" ? "Saving…" : "Save appearance"}
          </button>
          {lookMessage ? <span className="small muted">{lookMessage}</span> : null}
        </div>
      </Collapse>

      <Collapse title="Attributes" summary={`${ATTRIBUTES.length}`}>
        <div className="col" style={{ gap: 10 }}>
          {ATTRIBUTES.map((a) => (
            <Meter key={a.key} label={a.label} value={c[a.key]} />
          ))}
        </div>
      </Collapse>

      <Collapse title="Skills" summary={`${state.skills.length}`}>
        {state.skills.length === 0 ? (
          <span className="small muted">No skills yet.</span>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {state.skills.map((s) => (
              <div key={s.skill} className="row between small">
                <span className="muted">{s.label}</span>
                <span className="row" style={{ gap: 8 }}>
                  <span className="mono">{s.level}</span>
                  <span className="pill">{s.uses} uses</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </Collapse>

      <Collapse title="Save" summary={`Day ${state.save.day}`}>
        <div className="row between small">
          <span className="muted">Game date</span>
          <span>{fullDate(state.save.now)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Day count</span>
          <span>{state.save.day}</span>
        </div>
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          <span className="small muted">Password</span>
          {state.player.hasPassword ? (
            <span className="small muted">
              Your password is set. Use your player name and password to open this game on another device.
            </span>
          ) : (
            <>
              <span className="small muted">
                This save has no password yet. Set one so you can sign in with your player name.
              </span>
              <input
                id="set-password"
                className="input"
                type="password"
                autoComplete="new-password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setPasswordMessage(null);
                }}
                placeholder="New password, at least 6 characters"
              />
              <input
                id="confirm-password"
                className="input"
                type="password"
                autoComplete="new-password"
                value={passwordConfirm}
                onChange={(e) => {
                  setPasswordConfirm(e.target.value);
                  setPasswordMessage(null);
                }}
                placeholder="Type the password again"
              />
              <button
                type="button"
                className="btn btn-sm btn-accent"
                disabled={busy !== null || passwordInput.length < 6}
                onClick={() => void submitPassword()}
              >
                {busy === "password" ? "Saving…" : "Set password"}
              </button>
            </>
          )}
          {passwordMessage ? <span className="small muted">{passwordMessage}</span> : null}
        </div>
        <div className="col" style={{ gap: 8, marginTop: 8 }}>
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportSave}>
            Download recovery file
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy !== null}
            onClick={() => fileInputRef.current?.click()}
          >
            Open save from file
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={(e) => void importSave(e)}
          />
        </div>
        <span className="small muted" style={{ overflowWrap: "anywhere" }}>
          A recovery file holds your recovery code only. Opening it loads the live save on the server. It does not
          restore old game data.
        </span>
        {importMessage ? (
          <span
            className="small"
            style={{ overflowWrap: "anywhere", color: importError ? "var(--bad)" : "var(--muted)" }}
          >
            {importMessage}
          </span>
        ) : null}
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          <span className="small muted">Recovery code for this save</span>
          <code className="small mono" style={{ overflowWrap: "anywhere", userSelect: "all" }}>
            {recoveryCode}
          </code>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void copyRecovery()}>
            Copy recovery code
          </button>
          {copyMessage ? <span className="small muted">{copyMessage}</span> : null}
          {confirmRotate ? (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <span className="small muted" style={{ flex: "1 1 100%" }}>
                The old code stops working at once. Save the new code.
              </span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmRotate(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={busy !== null}
                onClick={() => void rotateRecovery()}
              >
                Confirm rotate
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={busy !== null}
              onClick={() => setConfirmRotate(true)}
            >
              Rotate recovery code
            </button>
          )}
          {recoveryActionMessage ? <span className="small muted">{recoveryActionMessage}</span> : null}
        </div>
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          <label className="field-label" htmlFor="recovery-code">
            Open a save with a recovery code
          </label>
          <input
            id="recovery-code"
            className="input"
            value={recoveryInput}
            onChange={(e) => {
              setRecoveryInput(e.target.value);
              setRecoveryMessage(null);
            }}
            placeholder="Paste recovery code"
            autoComplete="off"
          />
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy !== null || recoveryInput.trim().length < 8}
            onClick={() => void useRecovery()}
          >
            Open save
          </button>
          {recoveryMessage ? (
            <span className="small" style={{ color: "var(--bad)" }}>
              {recoveryMessage}
            </span>
          ) : null}
        </div>
      </Collapse>

      <Card className="flat">
        {!confirm ? (
          <button className="btn btn-ghost btn-block" onClick={() => setConfirm(true)}>
            Start a new game
          </button>
        ) : (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-ghost grow" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="btn btn-danger grow"
              onClick={async () => {
                setConfirm(false);
                await startNewGame();
              }}
            >
              Erase and restart
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
