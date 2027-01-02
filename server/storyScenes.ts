// Story scene files and their content versions. A version is a short hash of
// the SVG file. URLs include the version, so a new scene art reaches players
// at once, even with a long immutable cache.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** One scene file for each story scene key. */
export const STORY_SCENE_FILES: Record<string, string> = {
  day1: "day1.svg",
  "wedding-gracefield-community-church": "wedding-gracefield-community-church.svg",
  "wedding-civic-square": "wedding-civic-square.svg",
  "wedding-unity-community-park": "wedding-unity-community-park.svg",
  "honeymoon-nairobi": "honeymoon-nairobi.svg",
  "honeymoon-cape-town": "honeymoon-cape-town.svg",
  "honeymoon-paris": "honeymoon-paris.svg",
  "divorce-talk": "divorce-talk.svg",
  "closure-talk": "closure-talk.svg",
  interview: "interview.svg",
  "date-dinner": "date-dinner.svg",
  "date-cinema": "date-cinema.svg",
  "date-picnic": "date-picnic.svg",
  "date-safari": "date-safari.svg",
  "date-theme-park": "date-theme-park.svg",
  "date-beach": "date-beach.svg",
  "date-live-music": "date-live-music.svg",
  "date-museum": "date-museum.svg",
  "date-boat": "date-boat.svg",
  "date-cooking": "date-cooking.svg",
};

const versions = new Map<string, string>();

function scenePath(file: string): string | null {
  return (
    [resolve("dist/story-scenes", file), resolve("public/story-scenes", file)].find((p) => existsSync(p)) ?? null
  );
}

/** The file name for a scene key, or undefined for an unknown scene. */
export function sceneFileFor(scene: string): string | undefined {
  return STORY_SCENE_FILES[String(scene ?? "")];
}

/** The full path of a scene file, or null when it is missing. */
export function scenePathFor(scene: string): string | null {
  const file = sceneFileFor(scene);
  return file ? scenePath(file) : null;
}

/** Short content hash of a scene file. It changes when the art changes. */
export function sceneVersion(scene: string): string {
  const key = String(scene ?? "");
  const hit = versions.get(key);
  if (hit) return hit;
  const path = scenePathFor(key);
  const version = path ? createHash("sha1").update(readFileSync(path)).digest("hex").slice(0, 10) : "missing";
  versions.set(key, version);
  return version;
}
