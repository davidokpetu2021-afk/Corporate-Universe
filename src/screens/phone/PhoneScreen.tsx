import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useGame, useGameState } from "../../state/GameContext";
import { APP_FOLDERS, appById, PHONE_APPS, type AppFolder } from "./appMeta";
import {
  ApplicationDetail,
  BankApp,
  BillsApp,
  BusinessApp,
  CalendarApp,
  BoardPortalApp,
  ContactsApp,
  DealRoomApp,
  FoodApp,
  GymApp,
  HospitalApp,
  HousingApp,
  HustleApp,
  LinkedWorkApp,
  MailApp,
  MessageThread,
  MessagesApp,
  NewsWireApp,
  PoliceApp,
  PropertyApp,
  SportsApp,
  TradeApp,
  TrainingApp,
  WeatherApp,
  UniConnectApp,
} from "./apps";
import { clock, isMailNotification, naira, shortDate } from "../../lib/format";
import { PhoneFrame } from "../../components/PhoneFrame";
import { Banner } from "../../components/Bits";
import { LineIcon } from "../../components/Icons";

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
    case "housing":
      return <HousingApp />;
    case "food":
      return <FoodApp />;
    case "gym":
      return <GymApp />;
    case "hospital":
      return <HospitalApp />;
    case "hustle":
      return <HustleApp />;
    case "police":
      return <PoliceApp />;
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<"all" | AppFolder>("all");

  // Each app opens at its top-left before the browser paints, so the previous
  // app's scroll position never shows on the new app and the frame stays still.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    body.scrollTop = 0;
    body.scrollLeft = 0;
  }, [appId, npcId, applicationId]);

  // The only phone button is Back. It returns to the previous screen, or to
  // the phone home screen when the app was opened from a direct link.
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/phone");
  };

  useEffect(() => {
    if (!app || app.id === "mail") return;
    const unread = state.notifications.filter((n) => !n.read && n.app === app.id);
    unread.forEach((n) => void markRead(n.id));
  }, [app?.id]);

  const badges: Record<string, number> = {
    mail: state.notifications.filter((n) => !n.read && isMailNotification(n)).length,
    newswire: state.notifications.filter((n) => !n.read && n.app === "newswire").length,
    calendar: state.calendar.filter((e) => e.status === "overdue").length,
    bills: state.bills.filter((b) => b.status !== "paid").length,
    hospital: state.family?.medicalBills.filter((b) => b.status !== "paid").length ?? 0,
    police: state.policeCases?.some((c) => c.latest && c.canReport) ? 1 : 0,
  };

  const dock = PHONE_APPS.filter((a) => a.dock);
  const grid = PHONE_APPS.filter((a) => !a.dock);
  const needle = query.trim().toLowerCase();
  const shownGrid = grid.filter(
    (a) => (folder === "all" || a.folder === folder) && a.name.toLowerCase().includes(needle),
  );
  const firstName = state.character.preferred_name ?? state.character.first_name;

  return (
    <div className="page phone-page">
      <PhoneFrame
        className={npcId && appId === "messages" ? "chat-mode" : ""}
        onBack={goBack}
      >
        <div className="phone-body" ref={bodyRef}>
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
                  <LineIcon name="weather" color="var(--accent-2)" size={26} />
                  <span className="small muted">{naira(state.accounts.find((a) => a.kind === "personal")?.balance ?? 0)}</span>
                </div>
              </div>

              {state.jail.active ? (
                <Banner
                  tone="bad"
                  className="vivo-jail"
                  text={`In a cell for ${state.jail.reason}. ${state.jail.daysLeft} day${state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve it.`}
                >
                  In a cell for {state.jail.reason}. {state.jail.daysLeft} day
                  {state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve it.
                </Banner>
              ) : null}

              <div className="vivo-tools">
                <input
                  className="vivo-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps"
                  aria-label="Search apps"
                />
                <div className="vivo-folders" role="tablist" aria-label="App folders">
                  {APP_FOLDERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={folder === f.id}
                      className={`chip ${folder === f.id ? "selected" : ""}`.trim()}
                      onClick={() => setFolder(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {shownGrid.length === 0 ? (
                <span className="small muted">No app matches that search.</span>
              ) : (
                <div className="app-grid vivo-grid">
                  {shownGrid.map((a) => (
                    <Link key={a.id} to={`/phone/${a.id}`} className="app-tile vivo-tile">
                      <span
                        className="glyph vivo-glyph"
                        aria-hidden
                        style={{
                          background: `${a.color}1F`,
                          border: `1px solid ${a.color}55`,
                        }}
                      >
                        <LineIcon name={a.id} color={a.color} size={22} />
                      </span>
                      <span className="name">{a.name}</span>
                      {badges[a.id] ? <span className="app-badge">{badges[a.id]}</span> : null}
                    </Link>
                  ))}
                </div>
              )}

              <div className="vivo-dock">
                {dock.map((a) => (
                  <Link key={a.id} to={`/phone/${a.id}`} className="vivo-dock-item">
                    <span
                      className="glyph vivo-glyph"
                      aria-hidden
                      style={{
                        background: `${a.color}1F`,
                        border: `1px solid ${a.color}55`,
                      }}
                    >
                      <LineIcon name={a.id} color={a.color} size={22} />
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
              <div className="phone-appbar" style={{ borderBottomColor: app.color }}>
                <span className="phone-appbar-glyph" aria-hidden style={{ color: app.color }}>
                  <LineIcon name={app.id} color={app.color} size={20} />
                </span>
                <span className="phone-appbar-name">{app.name}</span>
                <span className="pill app-status" style={{ marginLeft: "auto" }}>
                  {app.status === "live" ? "live" : app.status === "partial" ? "partial" : "next stage"}
                </span>
              </div>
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
      </PhoneFrame>

    </div>
  );
}
