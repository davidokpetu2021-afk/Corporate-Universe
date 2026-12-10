import { Link } from "react-router-dom";
import { useGameState } from "../state/GameContext";
import { PageHead } from "../components/Bits";
import { naira } from "../lib/format";

export default function MoreScreen() {
  const state = useGameState();
  const personal = state.accounts.find((a) => a.kind === "personal");
  const links = [
    { to: "/people", title: "People", sub: `${state.relationships.length} contacts with relationship metrics` },
    { to: "/finance", title: "Finance", sub: `${naira(personal?.balance ?? 0)} across ${state.accounts.length} accounts` },
    {
      to: "/business",
      title: "Business",
      sub: state.companies.find((c) => c.player_owned)?.name ?? "No company yet",
    },
    { to: "/profile", title: "Profile", sub: `${state.character.first_name} ${state.character.surname}` },
    { to: "/phone/dealroom", title: "DealRoom", sub: "Negotiations and acquisitions - next stage" },
    { to: "/phone/boardportal", title: "BoardPortal", sub: "Governance and votes - next stage" },
  ];

  return (
    <div className="page">
      <PageHead title="More" sub="Sections outside the main tabs." />
      {links.map((l) => (
        <Link key={l.to} to={l.to} className="card">
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650 }}>{l.title}</span>
              <span className="small muted">{l.sub}</span>
            </div>
            <span className="muted" aria-hidden>
              ›
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
