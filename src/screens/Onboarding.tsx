import { useMemo, useState } from "react";
import { useGame } from "../state/GameContext";
import { Avatar, Banner, Collapse } from "../components/Bits";
import type { AttributeKey } from "../types";
import { ATTRIBUTES } from "../types";

const FACES = ["Round", "Angular", "Soft", "Long"];
const GENDERS = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
];
const SKIN_TONES = [
  { id: "deep", label: "Deep", swatch: "#4a2c1c" },
  { id: "dark", label: "Dark", swatch: "#6b3f24" },
  { id: "brown", label: "Brown", swatch: "#8d5a34" },
  { id: "tan", label: "Tan", swatch: "#b5794b" },
  { id: "light", label: "Light", swatch: "#d8a97e" },
  { id: "fair", label: "Fair", swatch: "#e8c6a4" },
];
const HAIR = ["Short", "Fade", "Braids", "Locs", "Bald"];
const ATTIRE = ["Business formal", "Smart casual", "Corporate minimal", "Creative"];

const STEPS = ["Identity", "Background", "Drive", "Path", "Attributes", "Review"];

export default function Onboarding() {
  const { config, createCharacter, restoreSave, loginPlayer, error, busy, offline } = useGame();
  const [step, setStep] = useState(0);
  const [playerName, setPlayerName] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [age, setAge] = useState(27);
  const [gender, setGender] = useState("male");
  const [face, setFace] = useState(FACES[0]);
  const [skinTone, setSkinTone] = useState(SKIN_TONES[2].id);
  const [hair, setHair] = useState(HAIR[0]);
  const [attire, setAttire] = useState(ATTIRE[0]);
  const household = "married";
  const [background, setBackground] = useState<string | null>(null);
  const [personality, setPersonality] = useState<string | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [allocation, setAllocation] = useState<Record<AttributeKey, number>>({
    intelligence: 0,
    communication: 0,
    leadership: 0,
    negotiation: 0,
    creativity: 0,
    networking: 0,
    discipline: 0,
    professionalism: 0,
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState("");
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [loginName, setLoginName] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  // Hooks must run in the same order on every render, so this stays above the early return.
  const spent = useMemo(() => Object.values(allocation).reduce((a, b) => a + b, 0), [allocation]);

  if (!config) return null;

  const remaining = config.allocationPoints - spent;
  const bg = config.backgrounds.find((b) => b.id === background);
  const pers = config.personalities.find((p) => p.id === personality);
  const chosenPath = config.startPaths.find((p) => p.id === path);

  const preview = (key: AttributeKey) =>
    Math.max(
      0,
      Math.min(
        100,
        config.baseAttribute + allocation[key] + (bg?.bonuses[key] ?? 0) + (pers?.bonuses[key] ?? 0),
      ),
    );

  const bump = (key: AttributeKey, delta: number) => {
    setLocalError(null);
    setAllocation((prev) => {
      const next = { ...prev, [key]: Math.max(0, Math.min(10, prev[key] + delta)) };
      const total = Object.values(next).reduce((a, b) => a + b, 0);
      if (total > config.allocationPoints) return prev;
      return next;
    });
  };

  const canContinue = [
    playerName.trim().length >= 2 &&
      password.length >= 6 &&
      firstName.trim().length >= 2 &&
      surname.trim().length >= 2 &&
      age >= 21 &&
      age <= 60,
    Boolean(background),
    Boolean(personality),
    Boolean(path),
    remaining >= 0,
    true,
  ][step];

  const problem = [
    playerName.trim().length < 2
      ? "Enter a player name of at least 2 letters."
      : password.length < 6
        ? "Use at least 6 characters for the password."
        : firstName.trim().length < 2
          ? "Enter a first name of at least 2 letters."
          : surname.trim().length < 2
            ? "Enter a surname of at least 2 letters."
            : age < 21 || age > 60
              ? "Age must be from 21 to 60."
              : "",
    "Choose one background to continue.",
    "Choose one personality orientation to continue.",
    "Choose one starting path to continue.",
    "You assigned more points than you have. Remove a point.",
    "",
  ][step];

  const previewPortrait = `/api/portrait-preview?${new URLSearchParams({
    name: `${firstName} ${surname}`.trim() || "New Player",
    age: String(age),
    gender,
    face,
    skinTone,
    hair,
    attire,
  }).toString()}`;

  const focusName = (id: string) => {
    window.setTimeout(() => document.getElementById(id)?.focus(), 0);
  };

  const advance = () => {
    if (!canContinue) {
      setLocalError(problem);
      if (step === 0) focusName(firstName.trim().length < 2 ? "firstName" : "surname");
      return;
    }
    setLocalError(null);
    setStep((s) => s + 1);
  };

  const submit = async () => {
    setLocalError(null);
    await createCharacter({
      playerName: playerName.trim(),
      password,
      firstName: firstName.trim(),
      surname: surname.trim(),
      age,
      gender,
      face,
      skinTone,
      hair,
      attire,
      household,
      background,
      personality,
      path,
      allocation,
    });
  };

  return (
    <div className="onboard">
      <div className="col" style={{ gap: 8 }}>
        <span className="brand-mark">THE CORPORATE UNIVERSE</span>
        <h1 className="page-title">{STEPS[step]}</h1>
        <Collapse title="Open a saved game" summary="Sign in or recovery code">
          <div className="col" style={{ gap: 8 }}>
            <label className="field-label" htmlFor="onboard-login-name">
              Player name
            </label>
            <input
              id="onboard-login-name"
              className="input"
              value={loginName}
              onChange={(e) => {
                setLoginName(e.target.value);
                setLoginError(null);
              }}
              placeholder="Your player name"
              autoComplete="username"
            />
            <label className="field-label" htmlFor="onboard-login-password">
              Password
            </label>
            <input
              id="onboard-login-password"
              className="input"
              type="password"
              value={loginPassword}
              onChange={(e) => {
                setLoginPassword(e.target.value);
                setLoginError(null);
              }}
              placeholder="Your password"
              autoComplete="current-password"
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy !== null || loginName.trim().length < 2 || loginPassword.length < 6}
              onClick={async () => {
                setLoginError(null);
                const problem = await loginPlayer(loginName, loginPassword);
                if (problem) setLoginError(problem);
              }}
            >
              Sign in
            </button>
            {loginError ? (
              <span className="small" style={{ color: "var(--bad)" }}>
                {loginError}
              </span>
            ) : null}
          </div>
          <div className="col" style={{ gap: 8 }}>
            <label className="field-label" htmlFor="onboard-recovery">
              Or use a recovery code
            </label>
            <input
              id="onboard-recovery"
              className="input"
              value={recovery}
              onChange={(e) => {
                setRecovery(e.target.value);
                setRecoveryError(null);
              }}
              placeholder="Paste your recovery code"
              autoComplete="off"
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy !== null || recovery.trim().length < 8}
              onClick={async () => {
                setRecoveryError(null);
                const problem = await restoreSave(recovery);
                if (problem) setRecoveryError(problem);
              }}
            >
              Open save
            </button>
            {recoveryError ? (
              <span className="small" style={{ color: "var(--bad)" }}>
                {recoveryError}
              </span>
            ) : null}
          </div>
        </Collapse>
        {step === 0 ? (
          <p className="small muted">
            Build a life in Lekota. Choose a background, set your strengths, then work, learn, invest, and grow.
          </p>
        ) : null}
        <div className="steps">
          {STEPS.map((s, i) => (
            <div key={s} className={`step-dot ${i <= step ? "active" : ""}`} />
          ))}
        </div>
      </div>

      {offline ? <Banner tone="bad">You are offline. Character creation needs the game server.</Banner> : null}
      {localError ?? error ? <Banner tone="bad">{localError ?? error}</Banner> : null}

      {step === 0 ? (
        <div className="col" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 10 }}>
            <div className="field grow">
              <label className="field-label" htmlFor="playerName">
                Player name
              </label>
              <input
                id="playerName"
                name="playerName"
                autoComplete="username"
                autoCapitalize="words"
                inputMode="text"
                enterKeyHint="next"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                maxLength={30}
              />
              <span className="small muted">Use it with your password to open this game.</span>
            </div>
            <div className="field grow">
              <label className="field-label" htmlFor="playerPassword">
                Password
              </label>
              <input
                id="playerPassword"
                name="playerPassword"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={100}
              />
              <span className="small muted">At least 6 characters.</span>
            </div>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <div className="field grow">
              <label className="field-label" htmlFor="firstName">
                First name
              </label>
              <input
                id="firstName"
                name="given-name"
                autoComplete="given-name"
                autoCapitalize="words"
                inputMode="text"
                enterKeyHint="next"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                maxLength={30}
              />
            </div>
            <div className="field grow">
              <label className="field-label" htmlFor="surname">
                Surname
              </label>
              <input
                id="surname"
                name="family-name"
                autoComplete="family-name"
                autoCapitalize="words"
                inputMode="text"
                enterKeyHint="done"
                value={surname}
                onChange={(e) => setSurname(e.target.value)}
                maxLength={30}
              />
            </div>
          </div>
          <div className="field">
            <span className="field-label">Age: {age}</span>
            <div className="row" style={{ gap: 10, alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Younger"
                disabled={age <= 21}
                onClick={() => setAge((v) => Math.max(21, v - 1))}
              >
                −
              </button>
              <input
                id="age"
                name="age"
                type="range"
                min={21}
                max={60}
                step={1}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                onInput={(e) => setAge(Number((e.target as HTMLInputElement).value))}
                aria-label="Age"
                style={{ padding: 0, background: "transparent", border: "none" }}
              />
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Older"
                disabled={age >= 60}
                onClick={() => setAge((v) => Math.min(60, v + 1))}
              >
                +
              </button>
            </div>
            <span className="small muted">Tap the track or use − and +. Range {21}–{60}.</span>
          </div>
          <div className="field">
            <span className="field-label">Gender</span>
            <div className="chip-row">
              {GENDERS.map((g) => (
                <button key={g.id} className={`chip ${gender === g.id ? "selected" : ""}`} onClick={() => setGender(g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Face preset</span>
            <div className="chip-row">
              {FACES.map((f) => (
                <button key={f} className={`chip ${face === f ? "selected" : ""}`} onClick={() => setFace(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Skin tone</span>
            <div className="chip-row">
              {SKIN_TONES.map((t) => (
                <button
                  key={t.id}
                  className={`chip ${skinTone === t.id ? "selected" : ""}`}
                  onClick={() => setSkinTone(t.id)}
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
              {HAIR.map((h) => (
                <button key={h} className={`chip ${hair === h ? "selected" : ""}`} onClick={() => setHair(h)}>
                  {h}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Home life</span>
            <p className="small muted">
              You start single. Kemi, Yetunde and Bisi are close friends who are open to a relationship. You can
              propose after three game months.
            </p>
          </div>
          <div className="field">
            <span className="field-label">Clothing style</span>
            <div className="chip-row">
              {ATTIRE.map((a) => (
                <button key={a} className={`chip ${attire === a ? "selected" : ""}`} onClick={() => setAttire(a)}>
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="col" style={{ gap: 10 }}>
          {config.backgrounds.map((b) => (
            <button
              key={b.id}
              className={`option ${background === b.id ? "selected" : ""}`}
              onClick={() => setBackground(b.id)}
            >
              <div className="col" style={{ gap: 3 }}>
                <span style={{ fontWeight: 650 }}>{b.name}</span>
                <span className="small muted">{b.blurb}</span>
                <span className="small" style={{ color: "var(--accent)" }}>
                  {Object.entries(b.bonuses)
                    .map(([k, v]) => `${k} +${v}`)
                    .join(" · ")}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {step === 2 ? (
        <div className="col" style={{ gap: 10 }}>
          {config.personalities.map((p) => (
            <button
              key={p.id}
              className={`option ${personality === p.id ? "selected" : ""}`}
              onClick={() => setPersonality(p.id)}
            >
              <div className="col" style={{ gap: 3 }}>
                <span style={{ fontWeight: 650 }}>{p.name}</span>
                <span className="small muted">{p.blurb}</span>
                <span className="small" style={{ color: "var(--accent)" }}>
                  {Object.entries(p.bonuses)
                    .map(([k, v]) => `${k} +${v}`)
                    .join(" · ")}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {step === 3 ? (
        <div className="col" style={{ gap: 10 }}>
          {config.startPaths.map((p) => (
            <button key={p.id} className={`option ${path === p.id ? "selected" : ""}`} onClick={() => setPath(p.id)}>
              <div className="col" style={{ gap: 3 }}>
                <span style={{ fontWeight: 650 }}>{p.name}</span>
                <span className="small muted">{p.blurb}</span>
                <span className="small" style={{ color: "var(--accent)" }}>
                  Objective: {p.objective}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {step === 4 ? (
        <div className="col" style={{ gap: 12 }}>
          <div className="card">
            <div className="row between">
              <span className="card-title">Points left</span>
              <span className="pill accent">{remaining} of {config.allocationPoints}</span>
            </div>
            <span className="small muted">Base {config.baseAttribute}</span>
          </div>
          {ATTRIBUTES.map((a) => (
            <div key={a.key} className="card" style={{ gap: 6 }}>
              <div className="row between">
                <div className="col">
                  <span style={{ fontWeight: 600 }}>{a.label}</span>
                  <span className="small muted">{a.effect}</span>
                </div>
                <div className="stepper">
                  <button onClick={() => bump(a.key, -1)} aria-label={`Remove ${a.label} point`}>
                    −
                  </button>
                  <span className="val">{allocation[a.key]}</span>
                  <button onClick={() => bump(a.key, 1)} aria-label={`Add ${a.label} point`} disabled={remaining <= 0}>
                    +
                  </button>
                </div>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${preview(a.key)}%` }} />
              </div>
              <span className="small muted mono">Final: {preview(a.key)}</span>
            </div>
          ))}
        </div>
      ) : null}

      {step === 5 ? (
        <div className="col" style={{ gap: 12 }}>
          <div className="card">
            <div className="row">
              <Avatar name={`${firstName} ${surname}`} portraitSrc={previewPortrait} size="lg" />
              <div className="col">
                <span style={{ fontWeight: 700, fontSize: 17 }}>
                  {firstName} {surname}
                </span>
                <span className="small muted">
                  {age} · {bg?.name} · {pers?.name}
                </span>
                <span className="small muted">
                  {face} face · {hair.toLowerCase()} hair · {attire.toLowerCase()}
                </span>
              </div>
            </div>
          </div>
          <div className="card">
            <span className="section-label">Starting path</span>
            <span style={{ fontWeight: 650 }}>{chosenPath?.name}</span>
            <span className="small muted">{chosenPath?.blurb}</span>
            <span className="small" style={{ color: "var(--accent)" }}>
              Opening balance: ₦400,000 – ₦800,000, set when your life begins.
            </span>
          </div>
          <div className="card">
            <span className="section-label">Attributes</span>
            <div className="stat-grid">
              {ATTRIBUTES.map((a) => (
                <div key={a.key} className="col" style={{ gap: 2 }}>
                  <span className="small muted">{a.label}</span>
                  <span className="mono" style={{ fontWeight: 700 }}>{preview(a.key)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="row" style={{ gap: 8, marginTop: "auto" }}>
        {step > 0 ? (
          <button className="btn btn-ghost" onClick={() => setStep((s) => s - 1)} disabled={busy !== null}>
            Back
          </button>
        ) : null}
        {step < STEPS.length - 1 ? (
          <button className="btn btn-accent grow" onClick={advance}>
            Continue
          </button>
        ) : (
          <button className="btn btn-accent grow" disabled={busy !== null} onClick={submit}>
            {busy === "create" ? "Creating save…" : "Enter Lekota"}
          </button>
        )}
      </div>
    </div>
  );
}
