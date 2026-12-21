export interface PhoneApp {
  id: string;
  name: string;
  glyph: string;
  status: "live" | "partial" | "next";
  color: string;
  /** Secondary icon colour kept for existing records and layout data. */
  color2?: string;
  dock?: boolean;
}

// App identity uses the shared palette: emerald, gold, calm blue and slate.
export const PHONE_APPS: PhoneApp[] = [
  { id: "messages", name: "Messages", glyph: "💬", status: "live", color: "#20A477", dock: true },
  { id: "mail", name: "Corporate Mail", glyph: "📮", status: "live", color: "#C4A66A" },
  { id: "linkedwork", name: "LinkedWork", glyph: "💼", status: "live", color: "#6D9FD6" },
  { id: "bank", name: "Bank", glyph: "🏦", status: "live", color: "#20A477", dock: true },
  { id: "bills", name: "Bills", glyph: "🧾", status: "live", color: "#C4A66A" },
  { id: "weather", name: "Weather", glyph: "🌦️", status: "live", color: "#6D9FD6" },
  { id: "sports", name: "Sports", glyph: "🏟️", status: "live", color: "#6D9FD6" },
  { id: "tradedesk", name: "Trade", glyph: "📊", status: "live", color: "#C4A66A" },
  { id: "mybusiness", name: "Business", glyph: "🏢", status: "live", color: "#C4A66A" },
  { id: "property", name: "Property", glyph: "🏡", status: "live", color: "#20A477" },
  { id: "housing", name: "Housing", glyph: "🏠", status: "live", color: "#20A477" },
  { id: "food", name: "Food Delivery", glyph: "🍲", status: "live", color: "#C4A66A" },
  { id: "gym", name: "Gym", glyph: "🏋️", status: "live", color: "#20A477" },
  { id: "hospital", name: "Hospital", glyph: "🏥", status: "live", color: "#6D9FD6" },
  { id: "police", name: "Police", glyph: "🚓", status: "live", color: "#6D9FD6" },
  { id: "uniconnect", name: "UniConnect", glyph: "🌐", status: "live", color: "#6D9FD6" },
  { id: "newswire", name: "NewsWire", glyph: "🗞️", status: "live", color: "#6D9FD6" },
  { id: "calendar", name: "Calendar", glyph: "🗓️", status: "live", color: "#C4A66A", dock: true },
  { id: "contacts", name: "Contacts", glyph: "📇", status: "live", color: "#6D9FD6", dock: true },
  { id: "training", name: "Training", glyph: "🎓", status: "live", color: "#6D9FD6" },
  { id: "boardportal", name: "Boardroom", glyph: "🗂️", status: "live", color: "#C4A66A" },
  { id: "dealroom", name: "DealRoom", glyph: "🤝", status: "live", color: "#20A477" },
];

export const appById = (id: string) => PHONE_APPS.find((a) => a.id === id);
