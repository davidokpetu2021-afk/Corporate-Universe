import { useState } from "react";
import { Link } from "react-router-dom";
import { useGameState } from "../state/GameContext";
import { Card, PageHead } from "../components/Bits";

/** Apply the saved eye-comfort setting to the whole app. */
export function applyComfortSetting(value: boolean): void {
  document.documentElement.dataset.comfort = value ? "on" : "off";
}

export default function MoreScreen() {
  const state = useGameState();
  const [comfort, setComfort] = useState(() => document.documentElement.dataset.comfort === "on");
  const owned = state.companies.find((c) => c.player_owned);
  const unread = state.notifications.filter((n) => !n.read).length;
  const links = [
    { to: "/life", title: "Life", meta: "Family, hospital, gym and adoption" },
    { to: "/people", title: "People", meta: `${state.relationships.length} contact${state.relationships.length === 1 ? "" : "s"}` },
    { to: "/finance", title: "Finance", meta: `${state.accounts.length} account${state.accounts.length === 1 ? "" : "s"}` },
    { to: "/business", title: "Business", meta: owned?.name ?? "Start a business" },
    { to: "/phone/boardportal", title: "Boardroom", meta: "Board meetings and papers" },
    { to: "/phone/dealroom", title: "DealRoom", meta: "Business contracts" },
    { to: "/phone/mail", title: "Corporate Mail", meta: "Official notices and letters" },
    { to: "/notifications", title: "Notifications", meta: `${unread} unread` },
    { to: "/profile", title: "Profile", meta: `${state.character.first_name} ${state.character.surname}` },
    { to: "/more/about", title: "About game", meta: "How to play" },
  ];

  const toggleComfort = () => {
    const next = !comfort;
    setComfort(next);
    applyComfortSetting(next);
    try {
      localStorage.setItem("cuniverse.comfort", next ? "on" : "off");
    } catch {
      // The setting still applies for this visit if storage is blocked.
    }
  };

  return (
    <div className="page">
      <PageHead title="More" />

      <Card className={comfort ? "accent" : ""}>
        <div className="row between" style={{ gap: 12 }}>
          <div className="col">
            <span style={{ fontWeight: 650 }}>Eye comfort</span>
            <span className="small muted">Larger text and a warmer, softer screen.</span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${comfort ? "selected" : ""}`}
            aria-pressed={comfort}
            onClick={toggleComfort}
          >
            {comfort ? "On" : "Off"}
          </button>
        </div>
      </Card>

      <div className="col" style={{ gap: 8 }}>
        {links.map((l) => (
          <Link key={l.to} to={l.to} className="card menu-row">
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{l.title}</span>
              <span className="row" style={{ gap: 8 }}>
                <span className="small muted">{l.meta}</span>
                <span className="muted" aria-hidden>
                  ›
                </span>
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
