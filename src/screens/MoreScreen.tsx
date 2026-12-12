import { Link } from "react-router-dom";
import { useGameState } from "../state/GameContext";
import { PageHead } from "../components/Bits";

export default function MoreScreen() {
  const state = useGameState();
  const links = [
    { to: "/life", title: "Life", meta: "Family, home, gym" },
    { to: "/people", title: "People", meta: `${state.relationships.length}` },
    { to: "/finance", title: "Finance", meta: `${state.accounts.length} accounts` },
    { to: "/business", title: "Business", meta: state.companies.find((c) => c.player_owned)?.name ?? "None" },
    { to: "/profile", title: "Profile", meta: `${state.character.first_name} ${state.character.surname}` },
    { to: "/phone/dealroom", title: "DealRoom", meta: "Next stage" },
    { to: "/phone/boardportal", title: "BoardPortal", meta: "Next stage" },
    { to: "/more/about", title: "About game", meta: "How to play" },
  ];

  return (
    <div className="page">
      <PageHead title="More" />
      {links.map((l) => (
        <Link key={l.to} to={l.to} className="card">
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
  );
}
