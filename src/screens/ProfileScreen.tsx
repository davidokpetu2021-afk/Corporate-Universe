import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { Card, Meter, PageHead } from "../components/Bits";
import { fullDate } from "../lib/format";
import { ATTRIBUTES } from "../types";

export default function ProfileScreen() {
  const state = useGameState();
  const { startNewGame, config } = useGame();
  const [confirm, setConfirm] = useState(false);
  const c = state.character;
  const background = config?.backgrounds.find((b) => b.id === c.background);
  const personality = config?.personalities.find((p) => p.id === c.personality);
  const path = config?.startPaths.find((p) => p.id === c.start_path);
  const homeNb = config?.neighbourhoods?.find((n) => n.id === c.home_neighbourhood);

  return (
    <div className="page">
      <PageHead title="Profile" sub="Persistent character and save." />

      <Card>
        <div className="row" style={{ gap: 12 }}>
          <div className="avatar lg">{`${c.first_name[0]}${c.surname[0]}`.toUpperCase()}</div>
          <div className="col">
            <span style={{ fontWeight: 700, fontSize: 17 }}>
              {c.first_name} {c.surname}
            </span>
            <span className="small muted">
              {c.age} · {background?.name}
            </span>
            <span className="small muted"
              style={{ color: "var(--accent)" }}
            >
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
        <div className="row between small">
          <span className="muted">Home</span>
          <span>{homeNb?.name ?? "New Market Gardens"}</span>
        </div>
      </Card>

      <span className="section-label">Attributes</span>
      <Card>
        <div className="col" style={{ gap: 10 }}>
          {ATTRIBUTES.map((a) => (
            <Meter key={a.key} label={a.label} value={c[a.key]} />
          ))}
        </div>
      </Card>

      <span className="section-label">Skills</span>
      <Card>
        {state.skills.length === 0 ? (
          <p className="small muted">No skills yet. Take on work tasks to build them.</p>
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
      </Card>

      <span className="section-label">Conversation models</span>
      <Card>
        <div className="row between small">
          <span className="muted">Main model</span>
          <span className="mono">{config?.aiModels?.primary ?? "—"}</span>
        </div>
        <div className="row between small">
          <span className="muted">Fallback model</span>
          <span className="mono">{config?.aiModels?.fallback ?? "none"}</span>
        </div>
        <div className="row between small">
          <span className="muted">Suggested lines</span>
          <span className="mono">{config?.aiModels?.suggestion ?? "—"}</span>
        </div>
        <p className="small muted">
          A fallback model answers when the main model is busy or out of quota. Set AI_FALLBACK_MODEL, and
          AI_FALLBACK_BASE_URL with AI_FALLBACK_API_KEY if it uses another provider.
        </p>
      </Card>

      <span className="section-label">Save</span>
      <Card>
        <div className="row between small">
          <span className="muted">World</span>
          <span className="mono">{state.save.worldId}</span>
        </div>
        <div className="row between small">
          <span className="muted">Game date</span>
          <span>{fullDate(state.save.now)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Day count</span>
          <span>{state.save.day}</span>
        </div>
        <div className="row between small">
          <span className="muted">Save version</span>
          <span>{state.save.version}</span>
        </div>
        <div className="row between small">
          <span className="muted">Object</span>
          <span className="mono small">{state.player.id.slice(0, 8)}…</span>
        </div>
      </Card>

      <span className="section-label">Build status</span>
      <Card>
        {[
          ["Server save and device key", "done"],
          ["Character creation and attributes", "done"],
          ["Time, salary, rent, notifications", "done"],
          ["Relationships and scripted messages", "done"],
          ["AI conversations with memory", "done"],
          ["Applications, interviews, offers", "done"],
          ["Work tasks and performance reviews", "in progress"],
          ["Markets, deals, boardroom", "in progress"],
        ].map(([label, status]) => (
          <div key={label} className="row between small">
            <span className="muted">{label}</span>
            <span className={`pill ${status === "done" ? "good" : ""}`}>{status}</span>
          </div>
        ))}
      </Card>

      <Card className="flat">
        {!confirm ? (
          <button className="btn btn-ghost btn-block" onClick={() => setConfirm(true)}>
            Start a new game
          </button>
        ) : (
          <>
            <p className="small muted">
              This starts a new character on this device. The previous save stays on the server but this device will not open it again.
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-ghost grow" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                className="btn btn-accent grow"
                onClick={async () => {
                  setConfirm(false);
                  await startNewGame();
                }}
              >
                Erase and restart
              </button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
