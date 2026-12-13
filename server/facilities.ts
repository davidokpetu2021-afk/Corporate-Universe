// City facility totals for the whole map.
//
// The master specification sets exact totals for each facility type. This file
// counts what the world actually contains, so a missing or extra facility is
// easy to see.
import { SIM } from "./sim.ts";
import { BUSINESSES, CIVIC_INSTITUTIONS, HEALTH_FACILITIES, HOTEL_IDS, LOCATIONS, SCHOOLS } from "./world.ts";
import { GYMS } from "./fitness.ts";

export interface FacilityGroup {
  key: string;
  label: string;
  target: number;
  count: number;
  names: string[];
  ok: boolean;
}

function group(key: string, label: string, target: number, names: string[]): FacilityGroup {
  return { key, label, target, count: names.length, names, ok: names.length === target };
}

function locationName(id: string): string {
  return LOCATIONS.find((l) => l.id === id)?.name ?? id;
}

/** Every facility total, with the facilities that make up each total. */
export function facilityAudit(): { groups: FacilityGroup[]; allOk: boolean; note: string } {
  const target = SIM.facilityTargets;
  const restaurants = BUSINESSES.filter((b) => b.type === "restaurant");
  const salons = BUSINESSES.filter((b) => b.type === "salon");
  const hospitals = HEALTH_FACILITIES.filter((f) => f.type === "hospital");
  const police = CIVIC_INSTITUTIONS.filter((c) => c.type === "police");
  const fire = CIVIC_INSTITUTIONS.filter((c) => c.type === "fire");
  const groups = [
    group("hotels", "Hotels", target.hotels, HOTEL_IDS.map(locationName)),
    group("restaurants", "Restaurants", target.restaurants, restaurants.map((b) => `${b.name} (${locationName(b.centreId)})`)),
    group("hospitals", "Hospitals", target.hospitals, hospitals.map((h) => h.name)),
    group("schools", "Schools", target.schools, SCHOOLS.map((s) => s.name)),
    group("gyms", "Gyms", target.gyms, GYMS.map((g) => g.name)),
    group("salons", "Salons", target.salons, salons.map((b) => `${b.name} (${locationName(b.centreId)})`)),
    group("policeStations", "Police stations", target.policeStations, police.map((c) => c.name)),
    group("fireStations", "Fire service stations", target.fireStations, fire.map((c) => c.name)),
  ];
  return {
    groups,
    allOk: groups.every((g) => g.ok),
    note: "Totals cover the whole city map. Changes to this list must keep every type on target.",
  };
}
