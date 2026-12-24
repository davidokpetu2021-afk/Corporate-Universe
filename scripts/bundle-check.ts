// Guards the built JavaScript chunks against size regressions.
// Run with: npx tsx scripts/bundle-check.ts (after npm run build)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const dir = "dist/assets";
if (!fs.existsSync(dir)) {
  throw new Error("dist/assets is missing. Run npm run build first.");
}

interface Chunk {
  file: string;
  raw: number;
  gzip: number;
}

const chunks: Chunk[] = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".js"))
  .map((file) => {
    const buf = fs.readFileSync(path.join(dir, file));
    return { file, raw: buf.length, gzip: zlib.gzipSync(buf).length };
  })
  .sort((a, b) => b.raw - a.raw);

if (chunks.length === 0) throw new Error("No JavaScript chunks found in dist/assets.");

const totalRaw = chunks.reduce((n, c) => n + c.raw, 0);
const totalGzip = chunks.reduce((n, c) => n + c.gzip, 0);
const entry = chunks.find((c) => /^index-.*\.js$/.test(c.file));
if (!entry) throw new Error("The main entry chunk (index-*.js) is missing.");

const ENTRY_MAX_RAW = 260 * 1024;
const CHUNK_MAX_RAW = 60 * 1024;
const TOTAL_MAX_RAW = 700 * 1024;
const TOTAL_MAX_GZIP = 220 * 1024;

const kb = (n: number) => `${(n / 1024).toFixed(1)} kB`;
const failures: string[] = [];
if (entry.raw > ENTRY_MAX_RAW) {
  failures.push(`Entry chunk ${entry.file} is ${kb(entry.raw)} (limit ${kb(ENTRY_MAX_RAW)}).`);
}
for (const c of chunks) {
  if (c !== entry && c.raw > CHUNK_MAX_RAW) {
    failures.push(`Chunk ${c.file} is ${kb(c.raw)} (limit ${kb(CHUNK_MAX_RAW)}).`);
  }
}
if (totalRaw > TOTAL_MAX_RAW) failures.push(`Total JavaScript is ${kb(totalRaw)} (limit ${kb(TOTAL_MAX_RAW)}).`);
if (totalGzip > TOTAL_MAX_GZIP) failures.push(`Total gzip JavaScript is ${kb(totalGzip)} (limit ${kb(TOTAL_MAX_GZIP)}).`);

console.log(
  `Bundle: ${chunks.length} chunks, entry ${kb(entry.raw)} (${kb(entry.gzip)} gzip), total ${kb(totalRaw)} (${kb(totalGzip)} gzip).`,
);
console.log("Largest chunks:");
for (const c of chunks.slice(0, 5)) console.log(`  ${c.file}  ${kb(c.raw)} (${kb(c.gzip)} gzip)`);

if (failures.length > 0) {
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(1);
}
console.log("Bundle check passed.");
