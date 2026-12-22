export type AppFolder = "work" | "money" | "life" | "social";

export interface PhoneApp {
  id: string;
  name: string;
  glyph: string;
  status: "live" | "partial" | "next";
  color: string;
  /** Secondary icon colour kept for existing records and layout data. */
  color2?: string;
  dock?: boolean;
  folder: AppFolder;
}

/** Home screen folders. Each tile sits in one folder. */
export const APP_FOLDERS: { id: "all" | AppFolder; label: string }[] = [
  { id: "all", label: "All" },
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "life", label: "Life" },
  { id: "social", label: "Social" },
];

// App identity uses the shared palette: emerald, gold, calm blue and slate.
export const PHONE_APPS: PhoneApp[] = [
  { id: "messages", name: "Messages", glyph: "💬", status: "live", color: "#20A477", dock: true, folder: "social" },
  { id: "mail", name: "Corporate Mail", glyph: "📮", status: "live", color: "#C4A66A", folder: "work" },
  { id: "linkedwork", name: "LinkedWork", glyph: "💼", status: "live", color: "#6D9FD6", folder: "work" },
  { id: "bank", name: "Bank", glyph: "🏦", status: "live", color: "#20A477", dock: true, folder: "money" },
  { id: "bills", name: "Bills", glyph: "🧾", status: "live", color: "#C4A66A", folder: "money" },
  { id: "weather", name: "Weather", glyph: "🌦️", status: "live", color: "#6D9FD6", folder: "life" },
  { id: "sports", name: "Sports", glyph: "🏟️", status: "live", color: "#6D9FD6", folder: "life" },
  { id: "tradedesk", name: "Trade", glyph: "📊", status: "live", color: "#C4A66A", folder: "money" },
  { id: "mybusiness", name: "Business", glyph: "🏢", status: "live", color: "#C4A66A", folder: "work" },
  { id: "property", name: "Property", glyph: "🏡", status: "live", color: "#20A477", folder: "money" },
  { id: "housing", name: "Housing", glyph: "🏠", status: "live", color: "#20A477", folder: "money" },
  { id: "food", name: "Food Delivery", glyph: "🍲", status: "live", color: "#C4A66A", folder: "life" },
  { id: "hustle", name: "City Hustle", glyph: "🚗", status: "live", color: "#C4A66A", folder: "work" },
  { id: "gym", name: "Gym", glyph: "🏋️", status: "live", color: "#20A477", folder: "life" },
  { id: "hospital", name: "Hospital", glyph: "🏥", status: "live", color: "#6D9FD6", folder: "life" },
  { id: "police", name: "Police", glyph: "🚓", status: "live", color: "#6D9FD6", folder: "life" },
  { id: "uniconnect", name: "UniConnect", glyph: "🌐", status: "live", color: "#6D9FD6", folder: "social" },
  { id: "newswire", name: "NewsWire", glyph: "🗞️", status: "live", color: "#6D9FD6", folder: "social" },
  { id: "calendar", name: "Calendar", glyph: "🗓️", status: "live", color: "#C4A66A", dock: true, folder: "life" },
  { id: "contacts", name: "Contacts", glyph: "📇", status: "live", color: "#6D9FD6", dock: true, folder: "social" },
  { id: "training", name: "Training", glyph: "🎓", status: "live", color: "#6D9FD6", folder: "work" },
  { id: "boardportal", name: "Boardroom", glyph: "🗂️", status: "live", color: "#C4A66A", folder: "work" },
  { id: "dealroom", name: "DealRoom", glyph: "🤝", status: "live", color: "#20A477", folder: "work" },
];

export const appById = (id: string) => PHONE_APPS.find((a) => a.id === id);
