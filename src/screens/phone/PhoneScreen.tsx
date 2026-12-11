import { Link, useNavigate, useParams } from "react-router-dom";
import { useGameState } from "../../state/GameContext";
import { appById, PHONE_APPS } from "./appMeta";
import {
  ApplicationDetail,
  BankApp,
  CalendarApp,
  BoardPortalApp,
  ContactsApp,
  DealRoomApp,
  LinkedWorkApp,
  MailApp,
  MessageThread,
  MessagesApp,
  MyBusinessApp,
  NewsWireApp,
  PropertyApp,
  TradeDeskApp,
  UniConnectApp,
} from "./apps";
import { clock, shortDate } from "../../lib/format";

function AppBody({ appId }: { appId: string }) {
  switch (appId) {
    case "uniconnect":
      return <UniConnectApp />;
    case "messages":
      return <MessagesApp />;
    case "mail":
      return <MailApp />;
    case "linkedwork":
      return <LinkedWorkApp />;
    case "bank":
      return <BankApp />;
    case "property":
      return <PropertyApp />;
    case "newswire":
      return <NewsWireApp />;
    case "calendar":
      return <CalendarApp />;
    case "mybusiness":
      return <MyBusinessApp />;
    case "contacts":
      return <ContactsApp />;
    case "tradedesk":
      return <TradeDeskApp />;
    case "boardportal":
      return <BoardPortalApp />;
    case "dealroom":
      return <DealRoomApp />;
    default:
      return null;
  }
}

export default function PhoneScreen() {
  const { appId: appParam, npcId, applicationId } = useParams();
  const state = useGameState();
  const navigate = useNavigate();
  const appId = appParam ?? (npcId ? "messages" : applicationId ? "linkedwork" : undefined);
  const app = appId ? appById(appId) : null;

  const badges: Record<string, number> = {
    mail: state.notifications.filter((n) => !n.read && n.app === "mail").length,
    newswire: state.notifications.filter((n) => !n.read && n.app === "newswire").length,
    calendar: state.calendar.filter((e) => e.status === "overdue").length,
  };

  return (
    <div className="page">
      <div className={npcId && appId === "messages" ? "phone chat-mode" : "phone"}>
        <div className="phone-status">
          <span>{clock(state.save.now)}</span>
          <span>Lekota · {state.character.preferred_name ?? state.character.first_name}</span>
          <span>◉ 84%</span>
        </div>

        <div className="phone-body">
        {!app ? (
          <>
            <div className="row between">
              <span className="section-label">Applications</span>
              <span className="small muted">{shortDate(state.save.now)}</span>
            </div>
            <div className="app-grid">
              {PHONE_APPS.map((a) => (
                <Link key={a.id} to={`/phone/${a.id}`} className={`app-tile ${a.status === "next" ? "locked" : ""}`}>
                  <span
                    className="glyph"
                    aria-hidden
                    style={{ color: a.color, background: `${a.color}1f`, border: `1px solid ${a.color}3d` }}
                  >
                    {a.glyph}
                  </span>
                  <span className="name">{a.name}</span>
                  {badges[a.id] ? <span className="app-badge">{badges[a.id]}</span> : null}
                </Link>
              ))}
            </div>
            <div className="row between small muted">
              <span>{state.notifications.filter((n) => !n.read).length} unread notifications</span>
              <span>{state.relationships.length} contacts</span>
            </div>
          </>
        ) : (
          <>
            <div className="row between">
              <button className="back-link" onClick={() => navigate("/phone")}>
                ← Phone
              </button>
              <span style={{ fontWeight: 650 }}>{app.name}</span>
              <span className={`pill ${app.status === "live" ? "good" : ""}`}>
                {app.status === "live" ? "live" : app.status === "partial" ? "partial" : "next stage"}
              </span>
            </div>
            <div className="hr" />
            {npcId && appId === "messages" ? (
              <MessageThread />
            ) : applicationId && app.id === "linkedwork" ? (
              <ApplicationDetail />
            ) : (
              <AppBody appId={app.id} />
            )}
          </>
        )}
        </div>
      </div>

      {!app ? (
        <p className="small muted">
          The phone is the main interface. Apps unlock with your role and seniority. Badges count real unread events.
        </p>
      ) : null}
    </div>
  );
}
