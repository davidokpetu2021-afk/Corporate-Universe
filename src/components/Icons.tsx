const PATHS: Record<string, string> = {
  messages:
    "M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  mail: "M3 6l9 6 9-6M3 6v12h18V6H3z",
  linkedwork:
    "M9 3h6v4h-6zM3 9h6v4H3zM15 9h6v4h-6zM9 15h6v4h-6zM9 7v2M9 13v2M15 7v2M15 13v2",
  bank: "M2 8l10-5 10 5v2H2V8zM4 10v8M8 10v8M12 10v8M16 10v8M20 10v8M2 20h20",
  bills: "M6 3h9l3 3v15H6V3zM9 8h6M9 12h6M9 16h4",
  weather:
    "M12 2a10 10 0 1 0 10 10A7 7 0 0 1 12 2zM4 14h16M6 17h12",
  sports: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 2v20M2 12h20",
  tradedesk:
    "M3 17l4-5 4 3 5-7 5 4M3 20h18",
  mybusiness:
    "M4 20V8l8-5 8 5v12M9 20v-6h6v6M4 20h16",
  property: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9z",
  housing: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9z",
  food: "M4 11h16a8 8 0 0 1-16 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3",
  gym: "M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12",
  hospital: "M4 20V8h16v12M4 20h16M10 8V4h4v4M12 11v6M9 14h6",
  police: "M12 2l8 3v6c0 5-3.4 8.6-8 11-4.6-2.4-8-6-8-11V5l8-3zM12 8l1.2 2.4 2.8.4-2 2 .5 2.7L12 14.2 9.5 15.5l.5-2.7-2-2 2.8-.4L12 8z",
  uniconnect: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20",
  newswire:
    "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  calendar:
    "M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M8 14h2M12 14h2M16 14h2",
  contacts:
    "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0",
  boardportal:
    "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
  dealroom:
    "M3 6h18v12H3zM7 6v12M17 6v12M3 12h18",
  training:
    "M12 3l9 5-9 5-9-5 9-5zM3 10v6c0 2 4 4 9 4s9-2 9-4v-6",
  hustle: "M3 17h2l2-6 4 4 3-8 4 3 3-4M3 20h18",
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9z",
  back: "M15 6l-6 6 6 6",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM10 18h4",
  world:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c2.5 2.8 3.8 6.2 3.8 10S14.5 19.2 12 22M12 2C9.5 4.8 8.2 8.2 8.2 12S9.5 19.2 12 22",
  career: "M4 7h16v12H4zM9 7V5h6v2M4 12h16",
  more: "M4 7h16M4 12h16M4 17h12",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  chevronDown: "M6 9l6 6 6-6",
  dots: "M12 5h.01M12 12h.01M12 19h.01",
  paperclip: "M21 12l-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z",
  copy: "M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  refresh: "M21 2v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 22v-6h6M21 12a9 9 0 0 1-15 6.7L3 16",
  check: "M4 12l5 5L20 6",
};

/** A consistent outline icon for navigation, menus and interface controls. */
export function LineIcon({
  name,
  color = "currentColor",
  size = 20,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const d = PATHS[name] ?? PATHS.messages;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
