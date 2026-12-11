export interface PhoneApp {
  id: string;
  name: string;
  glyph: string;
  status: "live" | "partial" | "next";
  color: string;
}

export const PHONE_APPS: PhoneApp[] = [
  { id: "uniconnect", name: "UniConnect", glyph: "◉", status: "live", color: "#4ecdc4" },
  { id: "messages", name: "Messages", glyph: "✉", status: "live", color: "#6c8cff" },
  { id: "mail", name: "Corporate Mail", glyph: "▤", status: "live", color: "#ff9f43" },
  { id: "linkedwork", name: "LinkedWork", glyph: "◈", status: "live", color: "#5ac8fa" },
  { id: "bank", name: "Bank", glyph: "◫", status: "live", color: "#7bd88f" },
  { id: "property", name: "Property", glyph: "⌂", status: "live", color: "#9ad07b" },
  { id: "tradedesk", name: "TradeDesk", glyph: "◭", status: "partial", color: "#b388ff" },
  { id: "boardportal", name: "BoardPortal", glyph: "▦", status: "partial", color: "#b388ff" },
  { id: "dealroom", name: "DealRoom", glyph: "⇄", status: "partial", color: "#b388ff" },
  { id: "newswire", name: "NewsWire", glyph: "◍", status: "live", color: "#ff6b9d" },
  { id: "calendar", name: "Calendar", glyph: "▣", status: "live", color: "#f6c445" },
  { id: "mybusiness", name: "MyBusiness", glyph: "▧", status: "partial", color: "#b388ff" },
  { id: "contacts", name: "Contacts", glyph: "☺", status: "live", color: "#ff8a5c" },
];

export const appById = (id: string) => PHONE_APPS.find((a) => a.id === id);
