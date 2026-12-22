import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Card, PageHead } from "../components/Bits";
import { hoursText, isOpenNow } from "../lib/hours";

// The city map follows the printed map: three rows of three districts.
const MAP: { id: string; label: string; color: string }[][] = [
  [
    { id: "high-income-residential", label: "High-Income", color: "#28473B" },
    { id: "industrial-logistics", label: "Industrial", color: "#464233" },
    { id: "retail-entertainment", label: "Retail & Leisure", color: "#48353A" },
  ],
  [
    { id: "middle-income-residential", label: "Middle-Income", color: "#343A4A" },
    { id: "cbd", label: "Business Core", color: "#46422F" },
    { id: "old-town", label: "Old Town", color: "#473A33" },
  ],
  [
    { id: "high-density-residential", label: "High-Density", color: "#463630" },
    { id: "civic-institutional", label: "Civic", color: "#2E4050" },
    { id: "waterfront-sports", label: "Waterfront", color: "#2B3E4B" },
  ],
];

// Preset searches only. Each one traces a key facility to the building that holds it.
const FACILITY_PRESETS = [
  { id: "gym", label: "Gym" },
  { id: "church", label: "Church" },
  { id: "mosque", label: "Mosque" },
  { id: "school", label: "School" },
  { id: "office", label: "Office" },
  { id: "hospital", label: "Hospital" },
  { id: "hotel", label: "Hotel" },
  { id: "restaurant", label: "Restaurant" },
  { id: "adoption", label: "Adoption home" },
] as const;

type FacilityPresetId = (typeof FACILITY_PRESETS)[number]["id"];

interface FacilityHit {
  key: string;
  name: string;
  locationId: string;
  detail?: string;
}

export default function WorldScreen() {
  const state = useGameState();
  const { config } = useGame();
  const locations = config?.locations ?? [];
  const communities = config?.communities ?? [];
  const holidays = config?.publicHolidays ?? [];
  const now = state.save.now;
  const current = state.character.location_id;
  const currentPlace = locations.find((l) => l.id === current);
  const [openDistrict, setOpenDistrict] = useState<string | null>(
    currentPlace?.districtId ?? "cbd",
  );
  const [openCommunity, setOpenCommunity] = useState<string | null>(currentPlace?.communityId ?? null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [preset, setPreset] = useState<FacilityPresetId | null>(null);

  const isOpen = (id: string) => isOpenNow(config?.locationHours?.[id], now, holidays);
  const currentName = currentPlace?.name ?? "Home";
  const districtLabel = MAP.flat().find((d) => d.id === openDistrict)?.label ?? "City";
  const outside = locations.filter((l) => !MAP.flat().some((d) => d.id === l.districtId));
  const businessReg = state.business?.registration ?? null;
  const businessLocId =
    businessReg && businessReg.status !== "sold"
      ? businessReg.operating_location ?? businessReg.registered_address ?? null
      : null;
  const businessLocation = businessLocId ? locations.find((l) => l.id === businessLocId) : undefined;
  const businessName = businessReg?.name ?? null;

  const districtCommunities = useMemo(
    () => communities.filter((c) => c.districtId === openDistrict),
    [communities, openDistrict],
  );
  const placesIn = (communityId: string) => locations.filter((l) => l.communityId === communityId);
  const openPlaces = districtCommunities.flatMap((c) => placesIn(c.id)).filter((l) => isOpen(l.id));

  const districtName = (id: string | null | undefined) => MAP.flat().find((d) => d.id === id)?.label ?? "";
  const searchHits = (id: FacilityPresetId): FacilityHit[] => {
    switch (id) {
      case "gym":
        return (state.gym?.gyms ?? []).map((g) => ({
          key: g.id,
          name: g.name,
          locationId: g.locationId,
          detail: g.address,
        }));
      case "church":
      case "mosque":
        return (config?.religiousInstitutions ?? [])
          .filter((r) => r.type === id)
          .map((r) => ({
            key: r.id,
            name: r.name,
            locationId: r.locationId,
            detail: id === "church" ? "Church" : "Mosque",
          }));
      case "school":
        return (config?.schools ?? []).map((s) => ({
          key: s.id,
          name: s.name,
          locationId: s.locationId,
          detail: `${s.level} · ${s.type}`,
        }));
      case "office":
        return (config?.corporateLocations ?? []).map((c) => ({
          key: c.id,
          name: c.name,
          locationId: c.locationId,
          detail: c.type.replace(/_/g, " "),
        }));
      case "hospital":
        return (config?.healthFacilities ?? []).map((h) => ({
          key: h.id,
          name: h.name,
          locationId: h.locationId,
          detail: h.type.replace(/_/g, " "),
        }));
      case "hotel":
        return locations
          .filter((l) => l.actions.some((a) => a.id === "stay"))
          .map((l) => ({ key: l.id, name: l.name, locationId: l.id, detail: "Hotel" }));
      case "restaurant":
        return (config?.businesses ?? [])
          .filter((b) => b.type === "restaurant")
          .map((b) => ({ key: b.id, name: b.name, locationId: b.centreId, detail: "Restaurant" }));
      case "adoption":
        return [
          {
            key: "hope-harbour-orphanage",
            name: "Hope Harbour Children's Home",
            locationId: "hope-harbour-orphanage",
            detail: "Adoption office",
          },
        ];
      default:
        return [];
    }
  };
  const hits = preset ? searchHits(preset) : [];
  const presetLabel = FACILITY_PRESETS.find((p) => p.id === preset)?.label ?? "Facility";

  return (
    <div className="page">
      <PageHead title="Lekota" />

      {state.story ? (
        <Card className="accent">
          <div className="row between">
            <span className="section-label">Year {state.story.year} · {state.story.phase}</span>
            <span className="pill">{state.story.effect.cost.toFixed(2)}× cost</span>
          </div>
          <span style={{ fontWeight: 650, fontSize: 13.5 }}>{state.story.headline}</span>
        </Card>
      ) : null}

      <div className="city-map">
        <div className="map-top">
          <span className="map-title">Lekota city plan</span>
          <div className="map-top-tools">
            <span className="map-scale">N ↑ · 0 — 5 km</span>
            <button
              type="button"
              className={`map-search-btn ${searchOpen ? "active" : ""}`}
              aria-expanded={searchOpen}
              aria-controls="world-facility-search"
              onClick={() => setSearchOpen((open) => !open)}
            >
              <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              Search
            </button>
          </div>
        </div>
        {searchOpen ? (
          <div id="world-facility-search" className="map-search-panel">
            <span className="small muted">Find a key facility. Pick a preset.</span>
            <div className="chips" role="group" aria-label="Facility filters">
              {FACILITY_PRESETS.map((p) => {
                const active = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`chip ${active ? "selected" : ""}`.trim()}
                    aria-pressed={active}
                    onClick={() => setPreset(active ? null : p.id)}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            {preset ? (
              <div className="col" style={{ gap: 6 }}>
                <span className="small muted">
                  {presetLabel} · {hits.length} found
                </span>
                <div className="list">
                  {hits.map((hit) => {
                    const loc = locations.find((l) => l.id === hit.locationId);
                    const open = loc ? isOpen(loc.id) : false;
                    const community = loc?.communityId
                      ? communities.find((c) => c.id === loc.communityId)?.name ?? ""
                      : "";
                    const area = loc
                      ? [loc.name !== hit.name ? loc.name : null, community, districtName(loc.districtId)]
                          .filter(Boolean)
                          .join(" · ")
                      : "Not on the city map";
                    const detail = [hit.detail, area].filter(Boolean).join(" · ");
                    const body = (
                      <>
                        <div className="grow col" style={{ gap: 2 }}>
                          <span style={{ fontWeight: 600, fontSize: 13.5 }}>{hit.name}</span>
                          <span className="small muted">{detail}</span>
                        </div>
                        {!loc ? (
                          <span className="pill">Not found</span>
                        ) : loc.id === current ? (
                          <span className="pill accent">You are here</span>
                        ) : open ? (
                          <span className="pill good">Open</span>
                        ) : (
                          <span className="pill">Closed</span>
                        )}
                      </>
                    );
                    return loc && open ? (
                      <Link key={hit.key} to={`/world/${loc.id}`} className="list-item">
                        {body}
                      </Link>
                    ) : (
                      <div key={hit.key} className="list-item closed-card" aria-disabled="true">
                        {body}
                      </div>
                    );
                  })}
                  {hits.length === 0 ? <p className="card-text">No facility in this preset yet.</p> : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="map-canvas">
          <div className="map-grid">
            {MAP.map((row, i) => (
              <div key={i} className="map-row">
                {row.map((d) => {
                  const group = locations.filter((l) => l.districtId === d.id);
                  const openCount = group.filter((l) => isOpen(l.id)).length;
                  const active = openDistrict === d.id;
                  const hasBusiness = businessLocation?.districtId === d.id;
                  return (
                    <button
                      key={d.id}
                      className={`map-tile ${active ? "active" : ""}`}
                      style={{ background: d.color }}
                      onClick={() => {
                        setOpenDistrict(active ? null : d.id);
                        setOpenCommunity(null);
                      }}
                      aria-pressed={active}
                    >
                      <span className="map-tile-name">{d.label}</span>
                      <span className="map-tile-count">{openCount}/{group.length} open</span>
                      {hasBusiness && businessName ? (
                        <span className="map-pin" title={`Your business: ${businessName}`}>
                          <i aria-hidden /> {businessName}
                        </span>
                      ) : null}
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
          <span className="map-hint">District → community → place</span>
        </div>
      </div>

      <Card className="map-drop">
        <div className="row between">
          <span className="section-label">{districtLabel} communities</span>
          <span className="small muted">{openPlaces.length} open now</span>
        </div>
        <div className="list">
          {districtCommunities.map((c) => {
            const group = placesIn(c.id);
            const active = openCommunity === c.id;
            const openCount = group.filter((l) => isOpen(l.id)).length;
            return (
              <div key={c.id} className="col" style={{ gap: 6 }}>
                <button
                  className="list-item"
                  aria-expanded={active}
                  onClick={() => setOpenCommunity(active ? null : c.id)}
                >
                  <div className="grow col">
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {c.name}
                      {c.residential ? <span className="pill" style={{ marginLeft: 6 }}>Residential</span> : null}
                    </span>
                    <span className="small muted">{c.character}</span>
                    <span className="small muted">
                      {group.length} place{group.length === 1 ? "" : "s"} · {openCount} open
                    </span>
                  </div>
                  <span className={`pill ${active ? "accent" : ""}`}>{active ? "Hide" : "Open"}</span>
                </button>

                {active ? (
                  <div className="list" style={{ marginLeft: 10 }}>
                    {group.map((l) => {
                      const open = isOpen(l.id);
                      const body = (
                        <>
                          <div className="grow col">
                            <span style={{ fontWeight: 600, fontSize: 13.5 }}>{l.name}</span>
                            <span className="small muted">{hoursText(config?.locationHours?.[l.id])}</span>
                            {businessLocId === l.id && businessName ? (
                              <span className="small" style={{ color: "#ffd34d" }}>
                                Your business: {businessName}
                              </span>
                            ) : null}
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
                    {group.length === 0 ? <p className="card-text">No facilities here yet.</p> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {districtCommunities.length === 0 ? (
            <p className="card-text">No communities in this district yet.</p>
          ) : null}
        </div>
      </Card>

      {businessLocation && businessName ? (
        <Card className="flat">
          <span className="section-label">Your business on the map</span>
          <div className="row between">
            <span>
              {businessName} · {businessLocation.name}
            </span>
            <Link className="btn btn-sm" to="/business">
              Open business
            </Link>
          </div>
        </Card>
      ) : null}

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

      {state.facilities ? (
        <Card className="flat">
          <span className="section-label">City facilities</span>
          <div className="col" style={{ gap: 2 }}>
            {state.facilities.groups.map((facility) => (
              <div key={facility.key} className="row between small">
                <span className="muted">{facility.label}</span>
                <span className="mono">
                  {facility.count} / {facility.target}
                  {facility.ok ? " ✓" : " — check"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="flat">
        <span className="section-label">Your position</span>
        <p className="card-text">
          {currentName}
          {currentPlace?.communityId
            ? ` · ${communities.find((c) => c.id === currentPlace.communityId)?.name ?? ""}`
            : ""}
          {` · day ${state.save.day} in the city`}
        </p>
      </Card>
    </div>
  );
}
