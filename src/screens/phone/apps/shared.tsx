import { useCallback, useEffect, useState } from "react";
import { useGame } from "../../../state/GameContext";
import { api } from "../../../lib/api";
import type { MessageMeta } from "../../../types";

export function parseMeta(raw: string | null): MessageMeta | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MessageMeta;
  } catch {
    return null;
  }
}

export function SuggestionChips({
  npcId,
  channel,
  presets,
  disabled,
  onPick,
}: {
  npcId: string;
  channel: "phone" | "face_to_face";
  presets: string[];
  disabled: boolean;
  onPick: (line: string) => void;
}) {
  const { config } = useGame();
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // A new contact or channel starts again from the plain presets.
  useEffect(() => {
    setLines([]);
    setLoaded(false);
  }, [npcId, channel]);

  const load = useCallback(async () => {
    if (!config?.aiAvailable) return;
    setLoading(true);
    try {
      const result = await api.suggestions(npcId, channel, true);
      setLines(result.suggestions);
      setLoaded(true);
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [npcId, channel, config?.aiAvailable]);

  const shown = loaded && lines.length > 0 ? lines : presets.slice(0, 3);

  return (
    <div className="suggest">
      <div className="row between">
        <span className="section-label">{loaded && lines.length > 0 ? "Suggested lines" : "Try one of these"}</span>
        <button
          className="btn btn-sm btn-ghost"
          disabled={disabled || loading || !config?.aiAvailable}
          onClick={() => void load()}
        >
          {loading ? "…" : "New"}
        </button>
      </div>
      <div className="chips">
        {shown.map((line) => (
          <button key={line} className="chip" disabled={disabled} onClick={() => onPick(line)}>
            {line}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 120;
  const height = 34;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / range) * height}`)
    .join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const OWNERSHIP_COLORS = ["var(--accent-2)", "var(--accent)", "var(--accent-4)", "var(--accent-3)"];
export const POLICE_CASE_STATUS: Record<string, string> = {
  none: "Not reported",
  pending: "Under review",
  recovered: "Recovered",
  closed: "Closed",
};
