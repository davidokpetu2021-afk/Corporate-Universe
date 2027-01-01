import { Link } from "react-router-dom";
import { useGameState } from "../state/GameContext";
import { PageHead } from "../components/Bits";

export default function MoreScreen() {
  const state = useGameState();
  const unread = state.notifications.filter((n) => !n.read).length;
  const links = [
    { to: "/life", title: "Life", meta: "Family, romance and stories" },
    { to: "/people", title: "People", meta: `${state.relationships.length} contact${state.relationships.length === 1 ? "" : "s"}` },
    { to: "/finance", title: "Finance", meta: `${state.accounts.length} account${state.accounts.length === 1 ? "" : "s"}` },
    { to: "/business", title: "Business", meta: state.companies.find((c) => c.player_owned)?.name ?? "Start a business" },
    { to: "/phone/boardportal", title: "Boardroom", meta: "Board meetings and papers" },
    { to: "/phone/dealroom", title: "DealRoom", meta: "Business contracts" },
    { to: "/phone/mail", title: "Corporate Mail", meta: "Official notices and letters" },
    { to: "/notifications", title: "Notifications", meta: `${unread} unread` },
    { to: "/profile", title: "Profile", meta: `${state.character.first_name} ${state.character.surname}` },
    { to: "/more/about", title: "About game", meta: "How to play" },
  ];

  return (
    <div className="page">
      <PageHead title="More" />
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