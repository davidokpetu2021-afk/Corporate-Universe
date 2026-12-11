import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Card, PageHead } from "../components/Bits";
import { hoursText, isOpenNow } from "../lib/hours";

// The city map follows the printed map: three rows of three districts.
const MAP: { id: string; label: string; color: string }[][] = [
  [
    { id: "high-income-residential", label: "High-Income", color: "#1f6f4a" },
    { id: "industrial-logistics", label: "Industrial", color: "#8a6b1f" },
    { id: "retail-entertainment", label: "Retail & Leisure", color: "#8a2b3b" },
  ],
  [
    { id: "middle-income-residential", label: "Middle-Income", color: "#3b3a6b" },
    { id: "cbd", label: "Business Core", color: "#6b6520" },
    { id: "old-town", label: "Old Town", color: "#7a4526" },
  ],
  [
    { id: "high-density-residential", label: "High-Density", color: "#7a3b2b" },
    { id: "civic-institutional", label: "Civic", color: "#2a5a7a" },
    { id: "waterfront-sports", label: "Waterfront", color: "#1f4f6b" },
  ],
];

export default function WorldScreen() {
  const state = useGameState();
  const { config } = useGame();
  const locations = config?.locations ?? [];
  const holidays = config?.publicHolidays ?? [];
  const now = state.save.now;
  const current = state.character.location_id;
  const [openDistrict, setOpenDistrict] = useState<string | null>(
    locations.find((l) => l.id === current)?.districtId ?? "cbd",
  );

  const places = useMemo(
    () => locations.filter((l) => l.districtId === openDistrict),
    [locations, openDistrict],
  );
  const isOpen = (id: string) => isOpenNow(config?.locationHours?.[id], now, holidays);
  const currentName = locations.find((l) => l.id === current)?.name ?? "Home";
  const districtLabel = MAP.flat().find((d) => d.id === openDistrict)?.label ?? "City";
  const outside = locations.filter((l) => !MAP.flat().some((d) => d.id === l.districtId));

  return (
    <div className="page">
      <PageHead title="Lekota" sub="Tap a district. Each tile opens only the places in that area." />

      {state.story ? (
        <Card className="accent">
          <div className="row between">
            <span className="section-label">Year {state.story.year} · {state.story.phase}</span>
            <span className="pill">{state.story.effect.cost.toFixed(2)}× cost</span>
          </div>
          <span style={{ fontWeight: 650, fontSize: 13.5 }}>{state.story.headline}</span>
          <p className="card-text" style={{ margin: "4px 0 0" }}>{state.story.effectLine}</p>
        </Card>
      ) : null}

      <div className="city-map">
        <div className="map-top">
          <span className="map-title">Lekota city plan</span>
          <span className="map-scale">N ↑ · 0 — 5 km</span>
        </div>
        <div className="map-canvas">
          <div className="map-grid">
            {MAP.map((row, i) => (
              <div key={i} className="map-row">
                {row.map((d) => {
                  const group = locations.filter((l) => l.districtId === d.id);
                  const openCount = group.filter((l) => isOpen(l.id)).length;
                  const active = openDistrict === d.id;
                  return (
                    <button
                      key={d.id}
                      className={`map-tile ${active ? "active" : ""}`}
                      style={{ background: d.color }}
                      onClick={() => setOpenDistrict(active ? null : d.id)}
                      aria-pressed={active}
                    >
                      <span className="map-tile-name">{d.label}</span>
                      <span className="map-tile-count">{openCount}/{group.length} open</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <span className="map-avenue map-avenue-h" aria-hidden />
          <span className="map-avenue map-avenue-v" aria-hidden />
          <span className="map-hub" aria-hidden>✈</span>
          <span className="map-lagoon" aria-hidden>Lekota Lagoon</span>
        </div>
        <div className="map-legend">
          <span><i className="map-dot open" /> Open now</span>
          <span><i className="map-dot shut" /> Closed</span>
          <span className="map-hint">Tap a district</span>
        </div>
      </div>

      <Card className="map-drop">
        <div className="row between">
          <span className="section-label">{districtLabel}</span>
          <span className="small muted">{places.filter((l) => isOpen(l.id)).length} open now</span>
        </div>
        <div className="list">
          {places.map((l) => {
            const open = isOpen(l.id);
            const body = (
              <>
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{l.name}</span>
                  <span className="small muted">{hoursText(config?.locationHours?.[l.id])}</span>
                </div>
                {l.id === current ? (
                  <span className="pill accent">You are here</span>
                ) : open ? (
                  <span className="pill good">Open</span>
                ) : (
                  <span className="pill">Closed</span>
                )}
              </>
            );
            return open ? (
              <Link key={l.id} to={`/world/${l.id}`} className="list-item">
                {body}
              </Link>
            ) : (
              <div key={l.id} className="list-item closed-card" aria-disabled="true">
                {body}
              </div>
            );
          })}
          {places.length === 0 ? <p className="card-text">No places in this district yet.</p> : null}
        </div>
      </Card>

      {outside.length > 0 ? (
        <Card>
          <span className="section-label">Outside the districts</span>
          <div className="list">
            {outside.map((l) =>
              isOpen(l.id) ? (
                <Link key={l.id} to={`/world/${l.id}`} className="list-item">
                  <div className="grow col">
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{l.name}</span>
                    <span className="small muted">{hoursText(config?.locationHours?.[l.id])}</span>
                  </div>
                  <span className="pill good">Open</span>
                </Link>
              ) : (
                <div key={l.id} className="list-item closed-card" aria-disabled="true">
                  <div className="grow col">
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{l.name}</span>
                    <span className="small muted">{hoursText(config?.locationHours?.[l.id])}</span>
                  </div>
                  <span className="pill">Closed</span>
                </div>
              ),
            )}
          </div>
        </Card>
      ) : null}

      <Card className="flat">
        <span className="section-label">Your position</span>
        <p className="card-text">{currentName} · day {state.save.day} in the city</p>
      </Card>
    </div>
  );
}
