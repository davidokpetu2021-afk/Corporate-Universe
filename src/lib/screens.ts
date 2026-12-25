import { PHONE_APPS } from "../screens/phone/appMeta";

export interface ScreenLink {
  to: string;
  label: string;
  group: string;
}

/** Every screen the command search can open. */
export const SCREENS: ScreenLink[] = [
  { to: "/", label: "Home", group: "Main" },
  { to: "/phone", label: "Phone", group: "Main" },
  { to: "/world", label: "World map", group: "Main" },
  { to: "/career", label: "Career", group: "Main" },
  { to: "/more", label: "More", group: "Main" },
  { to: "/notifications", label: "Notifications", group: "Main" },
  { to: "/life", label: "Life and family", group: "Main" },
  { to: "/people", label: "People", group: "Main" },
  { to: "/finance", label: "Finance", group: "Main" },
  { to: "/ledger", label: "Ledger", group: "Main" },
  { to: "/business", label: "Business", group: "Main" },
  { to: "/profile", label: "Profile and save", group: "Main" },
  { to: "/more/about", label: "About game and help", group: "Main" },
  ...PHONE_APPS.map((app) => ({ to: `/phone/${app.id}`, label: app.name, group: "Phone app" })),
];
