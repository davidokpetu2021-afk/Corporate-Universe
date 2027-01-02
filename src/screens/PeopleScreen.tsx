import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, CopyButton, Meter, PageHead } from "../components/Bits";

const METRICS = [
  { key: "trust", label: "Trust" },
  { key: "respect", label: "Respect" },
  { key: "loyalty", label: "Loyalty" },
  { key: "affection", label: "Affection" },
  { key: "fear", label: "Fear" },
  { key: "rivalry", label: "Rivalry" },
  { key: "influence", label: "Your influence" },
] as const;

export default function PeopleScreen() {
  const state = useGameState();
  const { config } = useGame();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="page">
      <PageHead title="People" />

      {state.relationships.filter((p) => !p.extra).map((p) => {
        const expanded = open === p.npc_id;
        const here = p.current_location === state.character.location_id;
        const placeName = config?.locations.find((l) => l.id === p.current_location)?.name ?? p.current_location;
        const extra = Boolean(p.extra);
        return (
          <Card key={p.id}>
            <button
              className="row"
              style={{ gap: 12, textAlign: "left", width: "100%" }}
              onClick={() => setOpen(expanded ? null : p.npc_id)}
            >
              <Avatar name={p.name} npcId={p.npc_id} />
              <div className="grow col">
                <span style={{ fontWeight: 650 }}>
                  {p.name}
                  {extra ? <span className="pill" style={{ marginLeft: 6 }}>Resident</span> : null}
                  {p.is_contact ? <span className="pill accent" style={{ marginLeft: 6 }}>Contact</span> : null}
                </span>
                <span className="small muted">
                  {p.gender_label ?? (p.gender === "female" ? "Woman" : "Man")} · {p.role}
                  {p.company_name ? ` · ${p.company_name}` : ""}
                  {" · "}
                  {config?.locations?.find((l) => l.id === p.current_location)?.name ?? p.current_location}
                  {p.current_activity ? ` · ${p.current_activity}` : ""}
                </span>
              </div>
              <span className="muted" aria-hidden>
                {expanded ? "▾" : "▸"}
              </span>
            </button>

            {expanded ? (
              <div className="col" style={{ gap: 12 }}>
                {extra ? (
                  <p className="small muted">Keeps to themselves. No number, no account, no chat.</p>
                ) : (
                  <>
                    <p className="card-text">{p.bio}</p>
                    {p.deceased ? <span className="pill bad">Deceased</span> : null}
                    <div className="row between small">
                      <span className="muted">Age</span>
                      <span>
                        {p.age ?? "-"}
                        {p.life_stage_label ? ` · ${p.life_stage_label}` : ""}
                      </span>
                    </div>
                    <div className="row between small">
                      <span className="muted">Gender</span>
                      <span>{p.gender_label ?? (p.gender === "female" ? "Woman" : "Man")}</span>
                    </div>
                    {p.household_label ? (
                      <div className="row between small">
                        <span className="muted">Home</span>
                        <span>{p.household_label}</span>
                      </div>
                    ) : null}
                    <div className="row between small">
                      <span className="muted">Status</span>
                      <span className={`pill ${p.online ? (p.busy ? "" : "good") : ""}`}>
                        {p.online_label ?? (p.online ? "Online" : "Offline")}
                      </span>
                    </div>
                    <div className="row between small">
                      <span className="muted">Account</span>
                      {p.account_number ? (
                        <span className="copy-value">
                          <span className="mono">{p.account_number}</span>
                          <CopyButton value={p.account_number} label="account number" />
                        </span>
                      ) : (
                        <span className="mono">—</span>
                      )}
                    </div>
                    <div className="col" style={{ gap: 8 }}>
                      {METRICS.map((m) => (
                        <Meter
                          key={m.key}
                          label={m.label}
                          value={p[m.key]}
                          tone={m.key === "rivalry" ? "bad" : m.key === "trust" ? "good" : undefined}
                        />
                      ))}
                    </div>
                    {p.summary ? (
                      <div className="col" style={{ gap: 4 }}>
                        <span className="section-label">Last impression</span>
                        <span className="small muted">{p.summary}</span>
                      </div>
                    ) : null}
                    <div className="row" style={{ gap: 8 }}>
                      {p.is_contact ? (
                        <Link className="btn btn-sm" to={`/phone/messages/${p.npc_id}`}>
                          Message {p.name.split(" ")[0]}
                        </Link>
                      ) : null}
                      {here ? (
                        <Link
                          className={`btn btn-sm ${p.is_contact ? "btn-ghost" : ""}`}
                          to={`/people/talk/${p.npc_id}`}
                        >
                          {p.can_talk ? "Talk in person" : `Level ${p.rank} · locked`}
                        </Link>
                      ) : (
                        <span className="small muted">At {placeName} now. Go there to talk.</span>
                      )}
                    </div>
                  </>
                )}
                {extra && here ? (
                  <div className="row" style={{ gap: 8 }}>
                    <Link className="btn btn-sm btn-ghost" to={`/people/talk/${p.npc_id}`}>
                      Talk in person
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}