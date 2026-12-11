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
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9z",
  back: "M15 6l-6 6 6 6",
};

export function SilhouetteIcon({
  name,
  color = "#000",
  size = 22,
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
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} fill={color} stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
