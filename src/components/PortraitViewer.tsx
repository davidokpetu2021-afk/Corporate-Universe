import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
  relation?: string;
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

  // Build the list of people we can move between with the viewer arrows.
  const subjects = useMemo<PortraitSubject[]>(() => {
    const list: PortraitSubject[] = [];
    const seen = new Set<string>();
    const add = (s: PortraitSubject, key: string) => {
      if (seen.has(key)) return;
      seen.add(key);
      list.push(s);
    };
    if (state.character?.player_id) {
      add(
        {
          name: `${state.character.first_name} ${state.character.surname}`.trim(),
          playerId: state.character.player_id,
          src: `/api/portrait/player/${encodeURIComponent(state.character.player_id)}`,
          role: state.employment?.role ?? "Job seeker",
          age: state.character.age,
          relation: "You",
        },
        `p:${state.character.player_id}`,
      );
    }
    for (const r of state.relationships ?? []) {
      if (!r?.npc_id) continue;
      add(
        {
          name: r.name,
          npcId: r.npc_id,
          src: `/api/portrait/${encodeURIComponent(r.npc_id)}.svg`,
          role: r.role,
          age: r.age,
          relation: r.kind,
        },
        `n:${r.npc_id}`,
      );
    }
    for (const p of state.locationPeople ?? []) {
      if (!p?.npc_id) continue;
      add(
        {
          name: p.name,
          npcId: p.npc_id,
          src: `/api/portrait/${encodeURIComponent(p.npc_id)}.svg`,
          role: p.role,
          age: p.age,
          relation: p.kind ?? "Nearby",
        },
        `n:${p.npc_id}`,
      );
    }
    const spouse = state.family?.spouse;
    if (spouse?.id) {
      add(
        {
          name: spouse.name,
          npcId: spouse.id,
          src: `/api/portrait/${encodeURIComponent(spouse.id)}.svg`,
          role: spouse.role,
          relation: "Spouse",
        },
        `n:${spouse.id}`,
      );
    }
    for (const child of state.family?.children ?? []) {
      if (!child?.id) continue;
      add(
        {
          name: child.name,
          npcId: child.id,
          src: `/api/portrait/${encodeURIComponent(child.id)}.svg`,
          role: "Child",
          relation: "Child",
        },
        `n:${child.id}`,
      );
    }
    return list;
  }, [state]);

  const currentIndex = useMemo(() => {
    if (!subject) return -1;
    return subjects.findIndex((s) => {
      if (subject.playerId && s.playerId === subject.playerId) return true;
      if (subject.npcId && s.npcId === subject.npcId) return true;
      return s.src === subject.src && s.name === subject.name;
    });
  }, [subject, subjects]);

  const go = (delta: number) => {
    if (subjects.length < 2 || currentIndex < 0) return;
    const next = (currentIndex + delta + subjects.length) % subjects.length;
    openPortrait(subjects[next]);
  };

  if (!subject) return null;

  let role = subject.role;
  let age = subject.age;
  if (subject.playerId && subject.playerId === state.character.player_id) {
    if (age === undefined || age === null || age === "") age = state.character.age;
    if (!role) role = state.employment?.role ?? "Job seeker";
  } else if (subject.npcId) {
    const known =
      (state.relationships ?? []).find((r) => r.npc_id === subject.npcId) ??
      (state.locationPeople ?? []).find((r) => r.npc_id === subject.npcId);
    if (known) {
      if (!role) role = known.role;
      if (age === undefined || age === null || age === "") age = known.age;
    }
    if (!role && state.family?.spouse?.id === subject.npcId) role = state.family.spouse.role;
  }

  // Relation text shown in the viewer.
  let relation = subject.relation;
  if (!relation) {
    if (subject.playerId && subject.playerId === state.character.player_id) {
      relation = "You";
    } else if (subject.npcId) {
      const known =
        (state.relationships ?? []).find((r) => r.npc_id === subject.npcId) ??
        (state.locationPeople ?? []).find((r) => r.npc_id === subject.npcId);
      if (known?.kind) relation = known.kind;
      else if (state.family?.spouse?.id === subject.npcId) relation = "Spouse";
      else if ((state.family?.children ?? []).some((c) => c.id === subject.npcId)) relation = "Child";
      else relation = "Resident";
    }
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
          <div className="row" style={{ gap: 6 }}>
            {subjects.length > 1 ? (
              <>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => go(-1)} aria-label="Previous portrait">
                  ‹
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => go(1)} aria-label="Next portrait">
                  ›
                </button>
              </>
            ) : null}
            <button type="button" className="btn btn-sm btn-ghost" autoFocus onClick={closePortrait}>
              Close
            </button>
          </div>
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
          {relation ? <span className="small muted">Relation: {relation}</span> : null}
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

