export interface PhoneApp {
  id: string;
  name: string;
  glyph: string;
  status: "live" | "partial" | "next";
  color: string;
  /** Icon colour pair for the vivo style tile. */
  color2?: string;
  dock?: boolean;
}

export const PHONE_APPS: PhoneApp[] = [
  { id: "messages", name: "Messages", glyph: "💬", status: "live", color: "#25d366", color2: "#0f9d58", dock: true },
  { id: "mail", name: "Corporate Mail", glyph: "📮", status: "live", color: "#ff9f43", color2: "#e8590c" },
  { id: "linkedwork", name: "LinkedWork", glyph: "💼", status: "live", color: "#3d9df6", color2: "#0b5ed7" },
  { id: "bank", name: "Bank", glyph: "🏦", status: "live", color: "#41c98b", color2: "#0e7a52", dock: true },
  { id: "bills", name: "Bills", glyph: "🧾", status: "live", color: "#ff7a59", color2: "#d9480f" },
  { id: "weather", name: "Weather", glyph: "🌦️", status: "live", color: "#56c8ff", color2: "#1c7ed6" },
  { id: "sports", name: "Sports", glyph: "🏟️", status: "live", color: "#9be15d", color2: "#2b8a3e" },
  { id: "tradedesk", name: "Trade", glyph: "📊", status: "live", color: "#b388ff", color2: "#6741d9" },
  { id: "mybusiness", name: "Business", glyph: "🏢", status: "live", color: "#ffd43b", color2: "#f08c00" },
  { id: "property", name: "Property", glyph: "🏡", status: "live", color: "#8ce99a", color2: "#2f9e44" },
  { id: "uniconnect", name: "UniConnect", glyph: "🌐", status: "live", color: "#4ecdc4", color2: "#0b7285" },
  { id: "newswire", name: "NewsWire", glyph: "🗞️", status: "live", color: "#ff6b9d", color2: "#c2255c" },
  { id: "calendar", name: "Calendar", glyph: "🗓️", status: "live", color: "#f6c445", color2: "#e67700", dock: true },
  { id: "contacts", name: "Contacts", glyph: "📇", status: "live", color: "#ff8a5c", color2: "#d9480f", dock: true },
  { id: "training", name: "Training", glyph: "🎓", status: "live", color: "#74c0fc", color2: "#1c7ed6" },
  { id: "boardportal", name: "BoardPortal", glyph: "🗂️", status: "partial", color: "#b388ff", color2: "#5f3dc4" },
  { id: "dealroom", name: "DealRoom", glyph: "🤝", status: "partial", color: "#b388ff", color2: "#5f3dc4" },
];

export const appById = (id: string) => PHONE_APPS.find((a) => a.id === id);
