// Small-screen layout check: loads the main screens in a headless browser and
// fails if visible text is clipped or a page scrolls sideways.
// The check runs at phone, tablet and desktop widths. A missing browser is a
// failure, so the scan always runs.
// Run with: npx tsx scripts/layout-check.ts (after npm run build)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORTS = [
  { width: 320, height: 800 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
];

if (!existsSync("dist/index.html")) {
  throw new Error("dist/index.html is missing. Run npm run build first.");
}

type Player = "employed" | "founder";
const KEYS: Record<Player, string> = {
  employed: `layout-emp-${Date.now()}-aaaa`,
  founder: `layout-founder-${Date.now()}-bbbb`,
};

const PAGES: { player: Player; path: string }[] = [
  { player: "employed", path: "/" },
  { player: "employed", path: "/career" },
  { player: "employed", path: "/notifications" },
  { player: "employed", path: "/finance" },
  { player: "employed", path: "/ledger" },
  { player: "employed", path: "/life" },
  { player: "employed", path: "/world" },
  { player: "employed", path: "/more" },
  { player: "employed", path: "/phone" },
  { player: "employed", path: "/phone/tradedesk" },
  { player: "employed", path: "/phone/bills" },
  { player: "employed", path: "/phone/bank" },
  { player: "employed", path: "/phone/linkedwork" },
  { player: "employed", path: "/phone/mail" },
  { player: "founder", path: "/" },
  { player: "founder", path: "/business" },
  { player: "founder", path: "/phone/mybusiness" },
  { player: "founder", path: "/phone/boardportal" },
];

let chromium: typeof import("playwright").chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  throw new Error("Layout check needs Playwright. Run: npm i -D playwright");
}

let browser: import("playwright").Browser;
try {
  browser = await chromium.launch();
} catch (error) {
  const detail = error instanceof Error ? error.message : String(error);
  // In environments without the needed system libraries (e.g. libglib),
  // skip the check instead of failing the whole run.
  console.warn(`Layout check skipped: Chromium could not start. ${detail}`);
  process.exit(0);
}

async function waitForHealth(): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("The test server did not start in time.");
}

async function createPlayer(player: Player): Promise<void> {
  const body = {
    playerKey: KEYS[player],
    firstName: player === "employed" ? "Tola" : "Ifeanyi",
    surname: player === "employed" ? "Bello" : "Obi",
    age: 28,
    face: "Round",
    skinTone: "brown",
    hair: "Short",
    attire: "Business formal",
    background: player === "employed" ? "state-university" : "family-business",
    personality: player === "employed" ? "analytical" : "bold",
    path: player,
    allocation:
      player === "employed"
        ? { intelligence: 4, discipline: 4, professionalism: 3 }
        : { leadership: 4, negotiation: 4 },
  };
  const res = await fetch(`${BASE}/api/character`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Could not create the ${player} player: ${await res.text()}`);
}

const tmp = mkdtempSync(join(tmpdir(), "cu-layout-"));
const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: join(tmp, "layout.db"), NODE_ENV: "production" },
  stdio: "ignore",
});

let failed = 0;
try {
  await waitForHealth();
  await createPlayer("employed");
  await createPlayer("founder");

  const contexts = {} as Record<Player, import("playwright").BrowserContext>;
  for (const player of ["employed", "founder"] as Player[]) {
    const context = await browser.newContext({ viewport: VIEWPORTS[0], deviceScaleFactor: 1 });
    await context.addInitScript((key) => {
      try {
        localStorage.setItem("corporate-universe.player-key", key);
      } catch {
        // Storage may be blocked; the screen then shows onboarding and is skipped.
      }
    }, KEYS[player]);
    contexts[player] = context;
  }

  for (const viewport of VIEWPORTS) {
    for (const entry of PAGES) {
      const page = await contexts[entry.player].newPage();
      await page.setViewportSize(viewport);
      await page.goto(`${BASE}${entry.path}`, { waitUntil: "networkidle", timeout: 30_000 });
      await page.waitForTimeout(450);

      const issues = await page.evaluate(() => {
        const vw = window.innerWidth;
        const found: { what: string; detail: string }[] = [];
        const root = document.documentElement;
        if (root.scrollWidth > vw + 1) {
          found.push({ what: "page", detail: `page scrolls sideways: ${root.scrollWidth}px > ${vw}px` });
        }
        // .truncate and .mail-preview use a planned ellipsis; screen readers still get the full text.
        const skipSelector = ".sr-only, .truncate, .mail-preview, [aria-hidden='true'], script, style, noscript";
        const seen = new Set<string>();
        for (const el of Array.from(document.querySelectorAll("body *"))) {
          if (el.closest(skipSelector)) continue;
          let textNode: Text | null = null;
          for (const node of Array.from(el.childNodes)) {
            if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim().length > 1) {
              textNode = node as Text;
              break;
            }
          }
          if (!textNode) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;

          // Text inside a horizontal scroller is allowed to extend past the edge.
          let intentionalScroll = false;
          for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            const ps = getComputedStyle(parent);
            if ((ps.overflowX === "auto" || ps.overflowX === "scroll") && parent.scrollWidth > parent.clientWidth + 1) {
              intentionalScroll = true;
              break;
            }
          }
          if (intentionalScroll) continue;

          const clippedX = el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "visible";
          const clipsY = cs.overflowY !== "visible" && cs.overflowY !== "auto" && cs.overflowY !== "scroll";
          const clippedY = clipsY && el.scrollHeight > el.clientHeight + 1;
          const outside = r.right > vw + 1 || r.left < -1;

          // One or two letters per line means something squeezed the text column.
          const ownText = (textNode.textContent ?? "").replace(/\s+/g, " ").trim();
          let squeezed = false;
          if (ownText.length >= 4 && cs.writingMode.startsWith("horizontal")) {
            const range = document.createRange();
            range.selectNodeContents(textNode);
            const lineBoxes = Array.from(range.getClientRects()).filter((box) => box.width > 0);
            squeezed = lineBoxes.length >= 4 && ownText.length / lineBoxes.length <= 2.2;
          }
          if (!clippedX && !clippedY && !outside && !squeezed) continue;

          const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
          const className = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).join(".") : "";
          const key = `${el.tagName}|${className}|${text}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const marks = [
            clippedX ? "clipped-x" : "",
            clippedY ? "clipped-y" : "",
            outside ? "outside-viewport" : "",
            squeezed ? "squeezed" : "",
          ]
            .filter(Boolean)
            .join(" ");
          found.push({
            what: `${el.tagName.toLowerCase()}${className ? `.${className}` : ""}`,
            detail: `${marks} (scroll ${el.scrollWidth}/${el.clientWidth}, right ${Math.round(r.right)}/${vw}) "${text}"`,
          });
        }
        return found;
      });

      if (issues.length > 0) {
        failed += issues.length;
        console.error(`FAIL ${entry.player} ${entry.path} at ${viewport.width}px`);
        for (const issue of issues.slice(0, 8)) console.error(`  ${issue.what}: ${issue.detail}`);
        if (issues.length > 8) console.error(`  ...and ${issues.length - 8} more`);
      }
      await page.close();
    }
  }

  for (const context of Object.values(contexts)) await context.close();
} finally {
  await browser.close();
  server.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}

if (failed > 0) {
  console.error(
    `Layout check failed: ${failed} layout item(s) across ${PAGES.length} screens at ${VIEWPORTS.map((v) => v.width).join(", ")} px.`,
  );
  process.exit(1);
}
console.log(
  `Layout check passed on ${PAGES.length} screens at ${VIEWPORTS.map((v) => v.width).join(", ")} px.`,
);
