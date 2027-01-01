import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useGameState } from "../state/GameContext";

/** The person shown in the full-size portrait viewer. */
export interface PortraitSubject {
  name: string;
  npcId?: string;
  playerId?: string;
  src: string;
  role?: string;
  age?: number | string | null;
}

let current: PortraitSubject | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Open the full-size portrait viewer for one person. */
export function openPortrait(subject: PortraitSubject) {
  current = subject;
  emit();
}

/** Close the full-size portrait viewer. */
export function closePortrait() {
  if (!current) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Full-size portrait with name, job and age, plus share and download. */
export function PortraitViewerHost() {
  const subject = useSyncExternalStore(subscribe, getSnapshot);
  const state = useGameState();
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setShareMessage(null);
    setFailed(false);
  }, [subject]);

  useEffect(() => {
    if (!subject) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePortrait();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [subject]);

  if (!subject) return null;

  let role = subject.role;
  let age = subject.age;
  if (subject.playerId && subject.playerId === state.character.player_id) {
    if (age === undefined || age === null || age === "") age = state.character.age;
    if (!role) role = state.employment?.role ?? "Job seeker";
  } else if (subject.npcId) {
    const known =
      state.relationships.find((r) => r.npc_id === subject.npcId) ??
      state.locationPeople?.find((r) => r.npc_id === subject.npcId);
    if (known) {
      if (!role) role = known.role;
      if (age === undefined || age === null || age === "") age = known.age;
    }
    if (!role && state.family?.spouse?.id === subject.npcId) role = state.family.spouse.role;
  }

  const hasAge = age !== undefined && age !== null && age !== "";
  const fileName = `${subject.name}-portrait.svg`.replace(/\s+/g, "-");

  const share = async () => {
    setShareMessage(null);
    const url = new URL(subject.src, window.location.origin).toString();
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: "image/svg+xml" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: subject.name });
        setShareMessage("Portrait shared.");
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title: subject.name, url });
        setShareMessage("Portrait shared.");
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareMessage("Portrait link copied.");
    } catch {
      setShareMessage("Sharing is not available here. Use Download portrait.");
    }
  };

  return createPortal(
    <div
      className="sheet-backdrop portrait-viewer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Portrait of ${subject.name}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) closePortrait();
      }}
    >
      <div className="sheet portrait-viewer">
        <div className="sheet-head">
          <span className="card-title">Portrait</span>
          <button type="button" className="btn btn-sm btn-ghost" autoFocus onClick={closePortrait}>
            Close
          </button>
        </div>
        <div className="portrait-viewer-frame">
          {failed ? (
            <span className="portrait-viewer-fallback">{initialsOf(subject.name)}</span>
          ) : (
            <img
              className="portrait-viewer-img"
              src={subject.src}
              alt={`Portrait of ${subject.name}`}
              onError={() => setFailed(true)}
            />
          )}
        </div>
        <div className="col" style={{ gap: 2 }}>
          <span style={{ fontWeight: 700, fontSize: 17 }}>{subject.name}</span>
          <span className="small muted">
            {role ?? "Resident"}
            {hasAge ? ` · Age ${age}` : ""}
          </span>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <a className="btn btn-sm btn-accent" href={subject.src} download={fileName}>
            Download portrait
          </a>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void share()}>
            Share portrait
          </button>
          {shareMessage ? <span className="small muted">{shareMessage}</span> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
