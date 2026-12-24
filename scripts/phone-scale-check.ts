// Static check for phone frame scaling guards.
// Run with: npx tsx scripts/phone-scale-check.ts
import fs from "node:fs";
const file = fs.readFileSync("src/components/PhoneFrame.tsx", "utf8");
if (!file.includes("ResizeObserver")) throw new Error("PhoneFrame missing ResizeObserver");
if (!file.includes("initialScale")) throw new Error("PhoneFrame missing initialScale");
if (!file.includes("DESIGN_WIDTH")) throw new Error("PhoneFrame missing design width");
console.log("Phone scale check passed.");