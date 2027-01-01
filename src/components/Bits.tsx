import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { LineIcon } from "./Icons";
import { useGame } from "../state/GameContext";
import { openPortrait } from "./PortraitViewer";

/** Plain text inside a bar, so text built from several parts still logs. */
function plainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(plainText).join("");
  return "";
}

/** Red or green feedback bar. It also sends its text as a full notification. */
export function Banner({
  tone,
  children,
  text,
}: {
  tone: "good" | "bad";
  children: ReactNode;
  text?: string;
  className?: string;
  onClick?: () => void;
  role?: string;
}) {
  const { logNotice } = useGame();
  const location = useLocation();
  const plain = (text ?? plainText(children)).trim();
  const lastLogged = useRef("");
  useEffect(() => {
    if (!plain) return;
    const key = `${tone}:${plain}`;
    // One mounted bar logs a line once, even when React runs the effect twice.
    if (lastLogged.current === key) return;
    lastLogged.current = key;
    logNotice(plain, tone, `${location.pathname}${location.search}`);
  }, [plain, tone, logNotice, location.pathname, location.search]);
  // Notices stay in the notification centre and pop up at the top. They do not
  // stay on the source page.
  return null;
}

/** A card that folds away to one bar. Tap the bar to show the content. */
export function Collapse({
  title,
  summary,
  children,
  className = "",
  defaultOpen = false,
}: {
  title: ReactNode;
  summary?: ReactNode;
  children: ReactNode;
  className?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`card collapse ${open ? "open" : ""} ${className}`.trim()}>
      <button
        type="button"
        className="collapse-head"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="collapse-title">{title}</span>
        <span className="collapse-side">
          {summary ? <span className="small muted">{summary}</span> : null}
          <span className="collapse-arrow" aria-hidden>
            <LineIcon name="chevronDown" size={16} />
          </span>
        </span>
      </button>
      {open ? <div className="collapse-body">{children}</div> : null}
    </section>
  );
}

export function Card({
  children,
  className = "",
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div className={`card ${className}`} onClick={onClick}>
      {children}
    </div>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="row between" style={{ gap: 6, flexWrap: "wrap" }}>
      <span className="section-label" style={{ minWidth: 0, flex: "1 1 auto" }}>{children}</span>
      {action ? <span style={{ flexShrink: 0 }}>{action}</span> : null}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint ? <span className="small muted">{hint}</span> : null}
    </div>
  );
}

export function Meter({ label, value, tone }: { label: string; value: number; tone?: "good" | "bad" | "food" }) {
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row between small">
        <span className="muted">{label}</span>
        <span className="mono">{value}</span>
      </div>
      <div className="bar-track">
        <div className={`bar-fill ${tone ?? ""}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function Avatar({
  name,
  npcId,
  playerId,
  portraitSrc,
  size = "",
  version,
  role,
  age,
}: {
  name: string;
  npcId?: string;
  playerId?: string;
  portraitSrc?: string;
  size?: "" | "sm" | "lg";
  /** Bump to bypass the browser cache after a look change. */
  version?: string | number | null;
  /** Job shown in the full-size portrait viewer. */
  role?: string;
  /** Age shown in the full-size portrait viewer. */
  age?: number | string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const baseSrc = portraitSrc
    ? portraitSrc
    : npcId
      ? `/api/portrait/${encodeURIComponent(npcId)}.svg`
      : playerId
        ? `/api/portrait/player/${encodeURIComponent(playerId)}.svg`
        : null;
  const src = baseSrc && version !== undefined && version !== null && version !== ""
    ? `${baseSrc}${baseSrc.includes("?") ? "&" : "?"}v=${encodeURIComponent(String(version))}`
    : baseSrc;
  const showImage = Boolean(src) && failedSrc !== src;
  // Tap a real portrait to open the full-size viewer. Initials stay static.
  const canOpen = showImage && Boolean(npcId || playerId);
  const open = () => openPortrait({ name, npcId, playerId, src: src ?? "", role, age });
  return (
    <div
      className={`avatar ${size}${canOpen ? " avatar-tap" : ""}`.trim()}
      role={canOpen ? "button" : undefined}
      tabIndex={canOpen ? 0 : undefined}
      aria-label={canOpen ? `View portrait of ${name}` : undefined}
      onClick={
        canOpen
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              open();
            }
          : undefined
      }
      onKeyDown={
        canOpen
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                open();
              }
            }
          : undefined
      }
    >
      {showImage ? (
        <img
          className="avatar-portrait"
          src={src ?? undefined}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        initials
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="back-link">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub ? <p className="page-sub">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

/** A compact row of tabs. It keeps long screens short and easy to scan. */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: { id: T; label: string; badge?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="seg-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={`seg-tab ${value === tab.id ? "active" : ""}`.trim()}
          onClick={() => onChange(tab.id)}
        >
          <span>{tab.label}</span>
          {tab.badge ? <span className="seg-badge">{tab.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Small copy button for account numbers and phone numbers. */
export function CopyButton({
  value,
  label = "number",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const text = value.replace(/\s+/g, "");
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand("copy");
        document.body.removeChild(area);
      } catch {
        ok = false;
      }
    }
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className={`copy-btn ${className}`.trim()}
      aria-label={copied ? "Copied" : `Copy ${label}`}
      title={copied ? "Copied" : `Copy ${label}`}
      onClick={(e) => void copy(e)}
      onMouseDown={(e) => e.preventDefault()}
    >
      <LineIcon name={copied ? "check" : "copy"} size={13} />
    </button>
  );
}
