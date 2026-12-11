import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useGame, useGameState } from "../../state/GameContext";
import { appById, PHONE_APPS } from "./appMeta";
import {
  ApplicationDetail,
  BankApp,
  BillsApp,
  BusinessApp,
  CalendarApp,
  BoardPortalApp,
  ContactsApp,
  DealRoomApp,
  LinkedWorkApp,
  MailApp,
  MessageThread,
  MessagesApp,
  NewsWireApp,
  PropertyApp,
  SportsApp,
  TradeApp,
  TrainingApp,
  WeatherApp,
  UniConnectApp,
} from "./apps";
import { clock, naira, shortDate } from "../../lib/format";
import { SilhouetteIcon } from "../../components/Icons";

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
    case "bills":
      return <BillsApp />;
    case "weather":
      return <WeatherApp />;
    case "sports":
      return <SportsApp />;
    case "tradedesk":
      return <TradeApp />;
    case "training":
      return <TrainingApp />;
    case "mybusiness":
      return <BusinessApp />;
    case "property":
      return <PropertyApp />;
    case "newswire":
      return <NewsWireApp />;
    case "calendar":
      return <CalendarApp />;
    case "contacts":
      return <ContactsApp />;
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
  const { liveNow, markRead } = useGame();
  const navigate = useNavigate();
  const appId = appParam ?? (npcId ? "messages" : applicationId ? "linkedwork" : undefined);
  const app = appId ? appById(appId) : null;

  useEffect(() => {
    if (!app) return;
    const unread = state.notifications.filter((n) => !n.read && n.app === app.id);
    unread.forEach((n) => void markRead(n.id));
  }, [app?.id]);

  const badges: Record<string, number> = {
    mail: state.notifications.filter((n) => !n.read && n.app === "mail").length,
    newswire: state.notifications.filter((n) => !n.read && n.app === "newswire").length,
    calendar: state.calendar.filter((e) => e.status === "overdue").length,
    bills: state.bills.filter((b) => b.status !== "paid").length,
  };

  const dock = PHONE_APPS.filter((a) => a.dock);
  const grid = PHONE_APPS.filter((a) => !a.dock);
  const firstName = state.character.preferred_name ?? state.character.first_name;

  return (
    <div className="page">
      <div className={npcId && appId === "messages" ? "phone chat-mode" : "phone"}>
        <div className="phone-body">
          {!app ? (
            <div className="vivo-home">
              <div className="vivo-wallpaper" aria-hidden />
              <div className="vivo-top">
                <span className="vivo-hi">Hello, {firstName}</span>
                <span className="small muted">{shortDate(state.save.now)}</span>
              </div>

              <div className="vivo-widget">
                <div className="col">
                  <span className="vivo-clock">{clock(liveNow ?? state.save.now)}</span>
                  <span className="small muted">
                    {state.weather.current.label} · {state.weather.current.high}°
                  </span>
                </div>
                <div className="col" style={{ alignItems: "flex-end" }}>
                  <span style={{ fontSize: 26 }} aria-hidden>{state.weather.current.icon}</span>
                  <span className="small muted">{naira(state.accounts.find((a) => a.kind === "personal")?.balance ?? 0)}</span>
                </div>
              </div>

              {state.jail.active ? (
                <div className="banner bad vivo-jail">
                  In a cell for {state.jail.reason}. {state.jail.daysLeft} day
                  {state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve it.
                </div>
              ) : null}

              <div className="app-grid vivo-grid">
                {grid.map((a) => (
                  <Link key={a.id} to={`/phone/${a.id}`} className="app-tile vivo-tile">
                    <span
                      className="glyph vivo-glyph"
                      aria-hidden
                      style={{
                        background: `linear-gradient(150deg, ${a.color}, ${a.color2 ?? a.color})`,
                        boxShadow: `0 6px 14px ${a.color}44`,
                      }}
                    >
                      <SilhouetteIcon name={a.id} color="#000" />
                    </span>
                    <span className="name">{a.name}</span>
                    {badges[a.id] ? <span className="app-badge">{badges[a.id]}</span> : null}
                  </Link>
                ))}
              </div>

              <div className="vivo-dock">
                {dock.map((a) => (
                  <Link key={a.id} to={`/phone/${a.id}`} className="vivo-dock-item">
                    <span
                      className="glyph vivo-glyph"
                      aria-hidden
                      style={{
                        background: `linear-gradient(150deg, ${a.color}, ${a.color2 ?? a.color})`,
                      }}
                    >
                      <SilhouetteIcon name={a.id} color="#000" />
                    </span>
                    {badges[a.id] ? <span className="app-badge">{badges[a.id]}</span> : null}
                  </Link>
                ))}
              </div>

              <div className="row between small muted vivo-foot">
                <span>{state.notifications.filter((n) => !n.read).length} unread</span>
                <span>{state.relationships.length} people in the city</span>
              </div>
            </div>
          ) : (
            <>
              <div className="phone-appbar" style={{ background: `linear-gradient(135deg, ${app.color}, ${app.color2 ?? app.color})` }}>
                <span className="phone-appbar-glyph" aria-hidden>
                  <SilhouetteIcon name={app.id} color="#000" size={20} />
                </span>
                <span className="phone-appbar-name">{app.name}</span>
                <span className={`pill ${app.status === "live" ? "good" : ""}`} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.2)", color: "#fff", border: "none" }}>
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

        <div className="phone-nav">
          <button type="button" className="phone-nav-home" onClick={() => navigate("/phone")} aria-label="Home">
            <SilhouetteIcon name="home" color="#fff" size={20} />
          </button>
          <button type="button" className="phone-nav-back" onClick={() => navigate(-1)} aria-label="Back">
            <SilhouetteIcon name="back" color="#fff" size={20} />
          </button>
        </div>
      </div>

      {!app ? (
        <p className="small muted">
          The phone is your interface: bills, sport, shares and the business books live here. Badges count real open items.
        </p>
      ) : null}
    </div>
  );
}
