// Builds flat vector story scenes that match the portrait art style.
// Run with: node scripts/build-story-scenes.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const OUT = "#2a1c15";
const W = 960;
const H = 540;
const dir = resolve("public/story-scenes");
mkdirSync(dir, { recursive: true });

const esc = (s) => s;
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const circ = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke = OUT, w = 3, extra = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;

function wrap(defs, ...bodies) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>${defs}</defs>
  ${bodies.join("\n")}
  </svg>`;
}

function sky(id, top, bottom) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
}

function clouds(seed = 1, color = "#fff7ea") {
  let out = "";
  const spots = [[110, 80], [340, 56], [640, 96], [840, 66]];
  spots.forEach(([x, y], i) => {
    const k = ((seed + i) % 3) * 10;
    out += `<g opacity="0.85">${[
      [0, 0, 34], [34, -10, 42], [74, 2, 30], [40, 12, 46],
    ].map(([dx, dy, r]) => circ(x + dx + k, y + dy, r, color)).join("")}</g>`;
  });
  return out;
}

function tree(x, y, scale = 1, leaf = "#5d8f58", dark = "#3e6b4a") {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${rect(-13, -150, 26, 150, "#8a5a3a", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${circ(0, -190, 78, leaf, `stroke="${OUT}" stroke-width="4"`)}
    ${circ(-62, -156, 56, dark, `stroke="${OUT}" stroke-width="4"`)}
    ${circ(64, -158, 58, dark, `stroke="${OUT}" stroke-width="4"`)}
    ${circ(6, -232, 54, "#7aa35f", `stroke="${OUT}" stroke-width="4"`)}
  </g>`;
}

function palm(x, y, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${path("M -10 0 C -4 -70, 4 -130, 16 -185 L 34 -180 C 22 -126, 16 -66, 12 0 Z", "#9c6a43", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 24 -182 C -10 -220, -52 -228, -84 -208 C -50 -198, -20 -190, 8 -162 Z", "#3e6b4a", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 26 -182 C -6 -246, 40 -262, 78 -250 C 48 -238, 30 -214, 18 -170 Z", "#4f7f55", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 28 -180 C 62 -224, 106 -224, 136 -198 C 102 -192, 62 -186, 34 -160 Z", "#5d8f58", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 20 -184 C 36 -226, 76 -248, 118 -244 C 82 -228, 50 -210, 36 -174 Z", "#3e6b4a", `stroke="${OUT}" stroke-width="4"`)}
  </g>`;
}

function citySkyline(y, fill, window = "#f3d58a") {
  const blocks = [[0, 70, 100], [60, 54, 60], [108, 88, 120], [186, 60, 80], [240, 74, 150], [308, 50, 90], [350, 96, 130], [438, 60, 100], [492, 70, 70], [556, 84, 140], [634, 56, 90], [684, 78, 110], [756, 60, 160], [808, 88, 80], [888, 72, 120]];
  let out = "";
  for (const [x, w, h] of blocks) {
    out += rect(x, y - h, w, h, fill, `stroke="${OUT}" stroke-width="3"`);
    for (let wy = y - h + 14; wy < y - 12; wy += 20) {
      for (let wx = x + 12; wx < x + w - 10; wx += 20) {
        if ((wx + wy) % 3 !== 0) out += rect(wx, wy, 8, 10, window, 'opacity="0.85"');
      }
    }
  }
  return out;
}

function ground(y, fill, lineColor = OUT) {
  return `${rect(0, y, W, H - y, fill)}<path d="M 0 ${y} H ${W}" fill="none" stroke="${lineColor}" stroke-width="3"/>`;
}

const scenes = {};

// 1. Quiet dinner
scenes["date-dinner"] = wrap(
  `${sky("g", "#3a2b45", "#8a5a52")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(0, 330, W, 210, "#7b4b3a")}${rect(0, 330, W, 16, "#a06a4c", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(640, 60, 260, 240, "#222a45", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${citySkyline(300, "#2f3a5c")}
  ${rect(760, 60, 14, 240, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(640, 200, 260, 14, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}
  ${line("M 742 60 V 200 M 640 120 H 900", "#d9c08c", 8)}
  ${rect(70, 90, 130, 96, "#d9b48c", `stroke="${OUT}" stroke-width="4" rx="6"`)}
  ${rect(86, 106, 98, 64, "#b5533c", `stroke="${OUT}" stroke-width="3" rx="4"`)}
  ${rect(260, 80, 120, 86, "#d9b48c", `stroke="${OUT}" stroke-width="4" rx="6"`)}
  ${rect(274, 94, 92, 58, "#2d6b5c", `stroke="${OUT}" stroke-width="3" rx="4"`)}
  ${line("M 480 0 L 480 76", OUT, 5)}${path("M 420 76 H 540 L 520 122 H 440 Z", "#c98a2b", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(480, 128, 14, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}
  <ellipse cx="480" cy="470" rx="250" ry="56" fill="#8f5a40" stroke="${OUT}" stroke-width="5"/>
  ${rect(430, 480, 100, 60, "#6d3f2c", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(480, 392, 16, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}${rect(472, 408, 16, 48, "#f5e4b8", `stroke="${OUT}" stroke-width="3"`)}
  ${circ(360, 412, 38, "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}${line("M 322 412 A 38 38 0 0 1 398 412", OUT, 3)}
  ${circ(600, 412, 38, "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}${line("M 562 412 A 38 38 0 0 1 638 412", OUT, 3)}
  ${path("M 300 350 H 340 L 334 420 H 306 Z", "#c0392b", `stroke="${OUT}" stroke-width="3" opacity="0.9"`)}
  ${path("M 620 350 H 660 L 654 420 H 626 Z", "#c0392b", `stroke="${OUT}" stroke-width="3" opacity="0.9"`)}
  ${rect(90, 380, 150, 120, "#4a6a86", `stroke="${OUT}" stroke-width="4" rx="14"`)}
  ${tree(850, 430, 0.75, "#5d8f58", "#3e6b4a")}`,
);

// 2. Cinema night
const seats = (() => {
  let s = "";
  for (let row = 0; row < 3; row++) {
    const y = 300 + row * 80;
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 100 + (row % 2) * 20;
      s += `<rect x="${x}" y="${y}" width="78" height="86" rx="14" fill="${row === 0 ? "#a84a3d" : row === 1 ? "#863b2a" : "#6d3f2c"}" stroke="${OUT}" stroke-width="4"/>`;
    }
  }
  return s;
})();
scenes["date-cinema"] = wrap(
  `${sky("s", "#0e1626", "#1c2a44")}`,
  `<rect width="${W}" height="${H}" fill="#191f2e"/>
  ${rect(120, 24, 720, 250, "#0b0f18", `stroke="${OUT}" stroke-width="6" rx="10"`)}
  ${rect(144, 44, 672, 210, "#f3dcae", `stroke="${OUT}" stroke-width="4" rx="4"`)}
  ${path("M 144 190 L 260 120 L 350 178 L 470 96 L 590 176 L 700 110 L 816 186 V 254 H 144 Z", "#c98a2b", `opacity="0.8"`)}
  ${circ(640, 106, 26, "#fff1c9")}
  ${rect(0, 180, 86, 170, "#7a2e40", `stroke="${OUT}" stroke-width="5"`)}
  ${rect(874, 180, 86, 170, "#7a2e40", `stroke="${OUT}" stroke-width="5"`)}
  ${line("M 30 200 H 70 M 30 240 H 70 M 30 280 H 70", "#571f2d", 4)}
  ${line("M 890 200 H 930 M 890 240 H 930 M 890 280 H 930", "#571f2d", 4)}
  ${seats}
  ${path("M 400 330 H 470 L 458 392 H 412 Z", "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(436, 322, 20, "#f7dfa1", `stroke="${OUT}" stroke-width="4"`)}
  ${path("M 496 344 H 540 L 534 392 H 502 Z", "#e9e2d0", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(518, 338, 12, "#c0392b", `stroke="${OUT}" stroke-width="3"`)}`,
);

// 3. Park picnic
scenes["date-picnic"] = wrap(
  `${sky("g", "#8fd3e8", "#d9f0d8")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(2)}
  ${circ(806, 86, 46, "#f7e08b", `stroke="${OUT}" stroke-width="4"`)}
  ${citySkyline(330, "#c8b9a0")}
  ${ground(330, "#7fb069", "#517a45")}
  <path d="M 0 390 Q 240 360 480 392 T 960 386 V 540 H 0 Z" fill="#6a9e58"/>
  ${tree(128, 430, 1.05)}
  <ellipse cx="480" cy="456" rx="290" ry="74" fill="#c0392b" stroke="${OUT}" stroke-width="5"/>
  <path d="M 200 456 H 760 M 290 400 V 514 M 480 386 V 530 M 670 400 V 514" stroke="#f5ead8" stroke-width="10" opacity="0.85"/>
  ${path("M 410 396 H 560 L 540 470 H 430 Z", "#c98a2b", `stroke="${OUT}" stroke-width="4"`)}
  ${line("M 430 400 Q 480 350 536 400", OUT, 5)}
  ${circ(372, 430, 26, "#f7a13b", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(398, 470, 22, "#d76a5a", `stroke="${OUT}" stroke-width="4"`)}
  ${path("M 575 420 q 30 -24 58 0 v 34 q -28 22 -58 0 Z", "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}
  ${line("M 594 414 V 462", OUT, 3)}
  ${path("M 790 110 Q 850 76 902 116 Q 850 122 800 158 Z", "#d76a5a", `stroke="${OUT}" stroke-width="4"`)}
  ${line("M 790 110 Q 760 200 720 300", OUT, 3)}`,
);

// 4. Safari trip
scenes["date-safari"] = wrap(
  `${sky("g", "#f2b46a", "#f8e2b0")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(3, "#fff2dc")}
  ${circ(760, 128, 62, "#ffe49a", `stroke="${OUT}" stroke-width="4"`)}
  <path d="M 0 320 Q 190 290 420 316 T 960 304 V 380 H 0 Z" fill="#c9a25c"/>
  ${ground(350, "#d9b46d", "#a37f43")}
  ${tree(206, 380, 1.15, "#7d9a55", "#5c7840")}
  ${[[520, 340], [610, 352], [710, 334]].map(([x, y]) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="46" ry="30" fill="#8b7a68" stroke="${OUT}" stroke-width="4"/><circle cx="40" cy="-14" r="18" fill="#8b7a68" stroke="${OUT}" stroke-width="4"/><path d="M 54 -22 q 22 8 26 26 q -8 -4 -14 -4 l 0 22 q -8 4 -14 0 l 0 -22 q -8 0 -14 4" fill="#8b7a68" stroke="${OUT}" stroke-width="3"/><rect x="-28" y="24" width="14" height="34" rx="5" fill="#8b7a68" stroke="${OUT}" stroke-width="3"/><rect x="10" y="24" width="14" height="34" rx="5" fill="#8b7a68" stroke="${OUT}" stroke-width="3"/></g>`).join("")}
  <g transform="translate(360 420)">
    <path d="M 0 40 L 30 0 H 190 L 220 40 V 96 H 0 Z" fill="#1f6f78" stroke="${OUT}" stroke-width="5"/>
    <rect x="26" y="8" width="168" height="44" rx="8" fill="#bfe2e4" stroke="${OUT}" stroke-width="4"/>
    <circle cx="54" cy="100" r="26" fill="#3a3d45" stroke="${OUT}" stroke-width="5"/><circle cx="54" cy="100" r="10" fill="#d9c08c" stroke="${OUT}" stroke-width="3"/>
    <circle cx="170" cy="100" r="26" fill="#3a3d45" stroke="${OUT}" stroke-width="5"/><circle cx="170" cy="100" r="10" fill="#d9c08c" stroke="${OUT}" stroke-width="3"/>
    <rect x="84" y="30" width="52" height="26" rx="6" fill="#e8c170" stroke="${OUT}" stroke-width="3"/>
  </g>`,
);

// 5. Theme park
const wheel = (() => {
  const spokes = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = 560 + Math.cos(a) * 190;
    const y = 230 + Math.sin(a) * 190;
    spokes.push(line(`M 560 230 L ${x.toFixed(0)} ${y.toFixed(0)}`, OUT, 3));
    spokes.push(circ(x.toFixed(0), y.toFixed(0), 16, i % 2 ? "#e8c170" : "#d76a5a", `stroke="${OUT}" stroke-width="3"`));
  }
  return `${circ(560, 230, 190, "none", `stroke="${OUT}" stroke-width="6"`)}${circ(560, 230, 166, "none", `stroke="${OUT}" stroke-width="2.5"`)}${spokes.join("")}${circ(560, 230, 22, "#f5ead8", `stroke="${OUT}" stroke-width="5"`)}${line("M 520 540 L 560 230 L 600 540", OUT, 8)}`;
})();
scenes["date-theme-park"] = wrap(
  `${sky("g", "#5f6fb0", "#f0a882")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(1, "#f7d9d0")}
  ${ground(420, "#6b8f5e", "#3e5c3a")}
  ${wheel}
  <path d="M 0 300 Q 120 210 240 280 T 450 250" fill="none" stroke="${OUT}" stroke-width="8"/>
  <path d="M 0 300 Q 120 210 240 280 T 450 250" fill="none" stroke="#e8c170" stroke-width="3" stroke-dasharray="4 10"/>
  ${[[70, 430], [790, 420], [860, 440]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M -54 0 L 0 -74 L 54 0 Z" fill="#d76a5a" stroke="${OUT}" stroke-width="4"/><rect x="-40" y="0" width="80" height="62" fill="#f5ead8" stroke="${OUT}" stroke-width="4"/><path d="M -54 0 H 54 M 0 -74 V 0" stroke="${OUT}" stroke-width="3"/></g>`).join("")}
  ${Array.from({ length: 9 }, (_, i) => { const x = 60 + i * 110; const y = 110 + (i % 2) * 24; return line(`M ${x} ${y} Q ${x + 55} ${y + 34} ${x + 110} ${y}`, OUT, 2) + circ(x, y, 7, "#ffe7a3", `stroke="${OUT}" stroke-width="2"`); }).join("")}
  <ellipse cx="360" cy="480" rx="90" ry="30" fill="#4f83a8" stroke="${OUT}" stroke-width="4"/>
  ${rect(330, 460, 60, 42, "#e8c170", `stroke="${OUT}" stroke-width="4" rx="6"`)}`,
);

// 6. Beach day
scenes["date-beach"] = wrap(
  `${sky("g", "#7fd0ef", "#ffe7c2")}`,
  `${sky("sea", "#2f8fb0", "#6bc3d1")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(4)}
  ${circ(790, 112, 56, "#ffe08a", `stroke="${OUT}" stroke-width="4"`)}
  <rect x="0" y="290" width="${W}" height="150" fill="url(#sea)"/>
  ${[0, 1, 2, 3].map((i) => path(`M ${40 + i * 240} 350 q 60 -20 120 0 q 60 20 120 0`, "none", `stroke="#eaf7f9" stroke-width="5" opacity="0.8"`)).join("")}
  ${ground(420, "#e8c98f", "#b5925c")}
  ${palm(120, 470, 1.05)}
  ${palm(884, 466, 0.9)}
  <g transform="translate(530 420)">
    ${line("M 0 90 V 0", OUT, 6)}
    ${path("M -150 0 Q 0 -104 150 0 Z", "#d76a5a", `stroke="${OUT}" stroke-width="5"`)}
    ${path("M -150 0 Q 0 -104 150 0 M 0 -52 V 0 M -75 -26 V 0 M 75 -26 V 0", "none", `stroke="${OUT}" stroke-width="3" opacity="0.6"`)}
    ${rect(-118, 10, 84, 52, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="12" transform="rotate(-6 -76 36)"`)}
    ${rect(44, 10, 84, 52, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="12" transform="rotate(6 86 36)"`)}
    ${circ(320, 82, 34, "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 288 78 q 22 -22 44 0 q 2 14 -12 22 q -22 4 -32 -22 Z", "#d76a5a", `stroke="${OUT}" stroke-width="2"`)}
  </g>`,
);

// 7. Live music night
scenes["date-live-music"] = wrap(
  `${sky("g", "#2a1d33", "#5b2f45")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(150, 56, 660, 280, "#1c1524", `stroke="${OUT}" stroke-width="5" rx="10"`)}
  ${rect(190, 96, 580, 210, "#3b2b4f", `stroke="${OUT}" stroke-width="4" rx="6"`)}
  ${path("M 190 306 L 500 96 L 770 306 Z", "#ffe7a3", `opacity="0.16"`)}
  ${path("M 300 306 L 480 96 L 560 306 Z", "#ffe7a3", `opacity="0.12"`)}
  ${circ(300, 80, 16, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}${circ(480, 72, 18, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}${circ(660, 80, 16, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}
  ${circ(480, 218, 34, "#e8c170", `stroke="${OUT}" stroke-width="4"`)}${line("M 480 252 V 330", OUT, 8)}${line("M 450 330 H 510", OUT, 8)}
  ${rect(220, 240, 70, 96, "#2f3a3d", `stroke="${OUT}" stroke-width="4" rx="8"`)}${circ(255, 268, 18, "#555b63", `stroke="${OUT}" stroke-width="3"`)}${circ(255, 306, 12, "#555b63", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(670, 240, 70, 96, "#2f3a3d", `stroke="${OUT}" stroke-width="4" rx="8"`)}${circ(705, 268, 18, "#555b63", `stroke="${OUT}" stroke-width="3"`)}${circ(705, 306, 12, "#555b63", `stroke="${OUT}" stroke-width="3"`)}
  ${ground(380, "#3a2b45")}
  ${Array.from({ length: 10 }, (_, i) => { const x = 40 + i * 96; const y = 402 + (i % 2) * 16; return `<g fill="#1b141c" stroke="${OUT}" stroke-width="3"><circle cx="${x}" cy="${y}" r="28"/><path d="M ${x - 38} ${y + 130} Q ${x} ${y + 44} ${x + 38} ${y + 130} Z"/></g>`; }).join("")}
  ${Array.from({ length: 12 }, (_, i) => { const x = 20 + i * 84; const y = 44 + (i % 3) * 16; return line(`M ${x} ${y + 40} Q ${x + 42} ${y + 66} ${x + 84} ${y + 40}`, OUT, 2) + circ(x + 42, y + 58, 6, i % 2 ? "#e8c170" : "#d76a5a", `stroke="${OUT}" stroke-width="2"`); }).join("")}`,
);

// 8. Museum date
scenes["date-museum"] = wrap(
  `${sky("g", "#e6d8bf", "#c9b592")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(0, 0, W, 70, "#d9c7a5", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(0, 70, W, 14, "#b89f76", `stroke="${OUT}" stroke-width="3"`)}
  ${ground(430, "#9b7d5c", "#6e583f")}
  ${[[80, 120, 150, 110, "#1f6f78"], [270, 134, 130, 96, "#b5533c"], [720, 118, 160, 116, "#3e6b4a"]].map(([x, y, w, h, c]) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e8d7b5" stroke="${OUT}" stroke-width="6"/><rect x="${x + 14}" y="${y + 14}" width="${w - 28}" height="${h - 28}" fill="${c}" stroke="${OUT}" stroke-width="3"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.22}" fill="#f0c9a4" stroke="${OUT}" stroke-width="3"/></g>`).join("")}
  <g transform="translate(490 420)">
    ${rect(-70, 0, 140, 96, "#d9c7a5", `stroke="${OUT}" stroke-width="5"`)}
    ${rect(-54, -8, 108, 104, "#b89f76", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M -44 -20 H 44 L 34 54 H -34 Z", "#8a5a3a", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M -44 -20 Q 0 -52 44 -20", "#e8d7b5", `stroke="${OUT}" stroke-width="5"`)}
    ${line("M -52 6 H 52 M -56 30 H 56", OUT, 4)}
  </g>
  ${rect(70, 440, 120, 66, "#6d3d63", `stroke="${OUT}" stroke-width="4" rx="10"`)}
  ${rect(780, 440, 120, 66, "#6d3d63", `stroke="${OUT}" stroke-width="4" rx="10"`)}
  ${palm(860, 430, 0.7)}`,
);

// 9. Boat ride
scenes["date-boat"] = wrap(
  `${sky("g", "#f39c7a", "#fbd9a0")}`,
  `${sky("sea", "#3b5f86", "#6f9bb5")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(2, "#ffe9d6")}
  ${circ(730, 160, 64, "#ffe49a", `stroke="${OUT}" stroke-width="4"`)}
  ${citySkyline(330, "#4a4560", "#ffe7a3")}
  <rect x="0" y="330" width="${W}" height="210" fill="url(#sea)"/>
  ${path("M 0 330 H 960", "none", `stroke="${OUT}" stroke-width="4"`)}
  <path d="M 180 330 Q 480 250 780 330" fill="none" stroke="${OUT}" stroke-width="7"/>
  ${[260, 380, 500, 620, 720].map((x) => line(`M ${x} 300 V 330`, OUT, 4)).join("")}
  ${[0, 1, 2, 3, 4].map((i) => path(`M ${30 + i * 190} ${390 + (i % 2) * 36} q 60 -16 120 0`, "none", `stroke="#ffe7a3" stroke-width="4" opacity="0.55"`)).join("")}
  <g transform="translate(390 400)">
    <path d="M -150 46 Q 0 96 150 46 L 120 82 Q 0 116 -120 82 Z" fill="#8a5a3a" stroke="${OUT}" stroke-width="5"/>
    <path d="M -104 46 H 104 L 86 -24 H -86 Z" fill="#e8c170" stroke="${OUT}" stroke-width="5"/>
    <rect x="-60" y="-70" width="120" height="50" rx="10" fill="#1f6f78" stroke="${OUT}" stroke-width="4"/>
    ${circ(-96, 10, 11, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}${circ(96, 10, 11, "#ffe7a3", `stroke="${OUT}" stroke-width="3"`)}
    ${line("M 0 -70 V -110", OUT, 5)}${path("M 0 -110 l 44 14 l -44 14 Z", "#d76a5a", `stroke="${OUT}" stroke-width="4"`)}
  </g>`,
);

// 10. Cooking class
scenes["date-cooking"] = wrap(
  `${sky("g", "#f1e3cf", "#d9c3a2")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(60, 40, 330, 150, "#d9c7a5", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${[0, 1].map((r) => [0, 1, 2, 3].map((c) => rect(84 + c * 76, 64 + r * 62, 54, 40, ["#b5533c", "#1f6f78", "#c98a2b", "#6d3d63"][(r + c) % 4], `stroke="${OUT}" stroke-width="3" rx="4"`)).join("")).join("")}
  ${rect(650, 50, 240, 150, "#d9c7a5", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${rect(670, 120, 200, 60, "#8fb3c9", `stroke="${OUT}" stroke-width="4" rx="6"`)}
  ${line("M 720 50 V 100 M 760 50 V 100 M 800 50 V 100", OUT, 4)}
  ${[[330, 130, "#d76a5a"], [820, 130, "#c98a2b"]].map(([x, y, c]) => `<g transform="translate(${x} ${y})">${line("M -30 -40 Q 0 -54 30 -40", OUT, 4)}${path("M -40 0 Q -50 76 0 88 Q 50 76 40 0 Z", c, `stroke="${OUT}" stroke-width="4"`)}</g>`).join("")}
  ${ground(400, "#a9754c", "#6e4a2e")}
  ${rect(160, 360, 640, 46, "#f0e0c4", `stroke="${OUT}" stroke-width="5" rx="10"`)}
  ${rect(250, 300, 150, 62, "#3a3d45", `stroke="${OUT}" stroke-width="4" rx="8"`)}
  ${path("M 274 300 H 376 L 360 256 H 290 Z", "#8f9aa3", `stroke="${OUT}" stroke-width="4"`)}
  ${path("M 290 256 Q 325 226 360 256", "#c9d1d6", `stroke="${OUT}" stroke-width="4"`)}
  ${line("M 300 220 q 10 -18 0 -34 M 340 220 q -10 -18 0 -34", "#f5ead8", 4, 'opacity="0.8"')}
  ${rect(470, 320, 180, 42, "#c98a2b", `stroke="${OUT}" stroke-width="4" rx="6"`)}
  ${circ(500, 314, 18, "#d76a5a", `stroke="${OUT}" stroke-width="3"`)}${circ(540, 310, 14, "#5d8f58", `stroke="${OUT}" stroke-width="3"`)}${circ(570, 316, 16, "#f7a13b", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(700, 340, 90, 22, "#3a3d45", `stroke="${OUT}" stroke-width="4" rx="4" transform="rotate(-8 745 350)"`)}
  ${rect(640, 450, 120, 90, "#e9e2d0", `stroke="${OUT}" stroke-width="4" rx="10"`)}
  ${line("M 670 470 H 730 M 670 490 H 730", OUT, 4)}`,
);

// 11. Wedding
scenes["wedding"] = wrap(
  `${sky("g", "#9fd8ec", "#e6f4dc")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(1)}
  ${circ(820, 90, 46, "#f7e08b", `stroke="${OUT}" stroke-width="4"`)}
  ${ground(330, "#7fb069", "#517a45")}
  ${tree(90, 420, 1.05)}
  ${tree(880, 420, 1.05)}
  <path d="M 330 420 Q 480 250 630 420 L 630 500 L 330 500 Z" fill="#f5ead8" stroke="${OUT}" stroke-width="5"/>
  ${rect(438, 500, 84, 40, "#e8c170", `stroke="${OUT}" stroke-width="4"`)}
  ${path("M 330 420 Q 480 250 630 420", "none", `stroke="#3e6b4a" stroke-width="14"`)}
  ${Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    const x = 330 + t * 300;
    const y = 420 - Math.sin(t * Math.PI) * 140;
    return circ(x, y, 20 + (i % 3) * 4, ["#d76a5a", "#f0c9a4", "#e8c170", "#ff9bb3"][i % 4], `stroke="${OUT}" stroke-width="3"`) + circ(x + 8, y - 8, 8, "#7fb069", `stroke="${OUT}" stroke-width="2"`);
  }).join("")}
  ${[0, 1].map((s) => [0, 1, 2].map((r) => {
    const x = s === 0 ? 90 + r * 62 : 690 + r * 62;
    const y = 450 + (r % 2) * 16;
    return `<g><rect x="${x}" y="${y}" width="54" height="64" rx="10" fill="#a84a3d" stroke="${OUT}" stroke-width="4"/><rect x="${x}" y="${y + 52}" width="54" height="8" fill="#e8c170" stroke="${OUT}" stroke-width="2"/></g>`;
  }).join("")).join("")}
  <path d="M 300 300 C 380 280 420 280 480 300 C 540 280 580 280 660 300" fill="none" stroke="${OUT}" stroke-width="2"/>
  ${Array.from({ length: 9 }, (_, i) => { const x = 300 + i * 45; const y = 300 + Math.sin((i / 8) * Math.PI) * -14; return circ(x, y, 8, ["#d76a5a", "#e8c170", "#f0c9a4"][i % 3], `stroke="${OUT}" stroke-width="2"`); }).join("")}`,
);

// 12. Honeymoon
scenes["honeymoon"] = wrap(
  `${sky("g", "#f7b77a", "#fbe3c2")}`,
  `${sky("sea", "#3b8fa8", "#7cc6c9")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(3, "#fff0dc")}
  ${circ(740, 150, 66, "#ffe08a", `stroke="${OUT}" stroke-width="4"`)}
  <rect x="0" y="300" width="${W}" height="130" fill="url(#sea)"/>
  ${[0, 1, 2, 3].map((i) => path(`M ${20 + i * 230} ${350 + (i % 2) * 30} q 70 -18 140 0`, "none", `stroke="#ffffff" stroke-width="4" opacity="0.55"`)).join("")}
  ${ground(410, "#e8c98f", "#b5925c")}
  ${palm(120, 460, 1.0)}
  <g transform="translate(470 430)">
    ${path("M -130 60 H 130 V 92 H -130 Z", "#9c6a43", `stroke="${OUT}" stroke-width="5"`)}
    ${line("M -100 60 V 0 M 100 60 V 0", OUT, 6)}
    ${path("M -150 0 H -50 L -60 -46 H -140 Z", "#d76a5a", `stroke="${OUT}" stroke-width="4"`)}
    ${path("M 50 0 H 150 L 140 -46 H 60 Z", "#d76a5a", `stroke="${OUT}" stroke-width="4"`)}
    ${rect(-28, -44, 56, 44, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${circ(0, -70, 16, "#e8c170", `stroke="${OUT}" stroke-width="3"`)}
  </g>
  <g transform="translate(760 390)">
    ${rect(-70, -50, 110, 70, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="10" transform="rotate(-8)"`)}
    ${line("M -50 -60 q 20 -30 40 -10", OUT, 4)}
    ${circ(10, 20, 10, "#3a3d45", `stroke="${OUT}" stroke-width="3"`)}
  </g>
  <g transform="translate(190 120)">${path("M -50 0 L 20 0 L 44 12 H 10 L 0 14 L -10 12 L -50 12 Z", "#f5ead8", `stroke="${OUT}" stroke-width="3"`)}${line("M 20 0 l 16 -16 l 10 4", OUT, 3)}</g>`,
);

// 13. Day 1 in Lekota
scenes["day1"] = wrap(
  `${sky("g", "#8fd3e8", "#f8e8c8")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(2)}
  ${rect(0, 210, 130, 240, "#d9b48c", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(120, 150, 150, 300, "#e8c9a5", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(260, 250, 120, 200, "#c98a2b", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(620, 200, 140, 250, "#d9b48c", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(750, 140, 210, 310, "#e8c9a5", `stroke="${OUT}" stroke-width="4"`)}
  ${[60, 160, 200, 290, 680, 790, 850].map((x, i) => [0, 1, 2].map((r) => rect(x, 190 + r * 60 + (i % 2) * 14, 34, 34, "#7fb3c9", `stroke="${OUT}" stroke-width="3"`)).join("")).join("")}
  ${ground(440, "#b89a7a", "#7a6348")}
  ${rect(0, 506, W, 34, "#6e6e7a")}
  ${Array.from({ length: 6 }, (_, i) => rect(i * 180 + 20, 514, 100, 12, "#f5ead8"))}
  <g transform="translate(430 420)">
    ${path("M -70 20 H 70 L 56 -24 H -56 Z", "#1f6f78", `stroke="${OUT}" stroke-width="5"`)}
    ${rect(-42, -66, 84, 44, "#bfe2e4", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${circ(-42, 26, 20, "#3a3d45", `stroke="${OUT}" stroke-width="4"`)}${circ(42, 26, 20, "#3a3d45", `stroke="${OUT}" stroke-width="4"`)}
  </g>
  ${[[720, 450], [790, 470]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path d="M -50 0 L 0 -50 L 50 0 Z" fill="${i ? "#d76a5a" : "#c98a2b"}" stroke="${OUT}" stroke-width="4"/><rect x="-40" y="0" width="80" height="34" fill="#f5ead8" stroke="${OUT}" stroke-width="4"/></g>`).join("")}
  ${tree(860, 450, 0.8)}`,
);

// 14. Divorce talk
scenes["divorce-talk"] = wrap(
  `${sky("g", "#5c4b52", "#b98c7a")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(620, 60, 270, 250, "#3f4a63", `stroke="${OUT}" stroke-width="6" rx="8"`)}
  ${citySkyline(310, "#2f3a52", "#c9b78f")}
  ${rect(748, 60, 14, 250, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}${rect(620, 180, 270, 14, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}
  ${ground(380, "#8a6a52", "#5e4735")}
  ${rect(330, 396, 300, 30, "#d9b48c", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${rect(356, 426, 26, 84, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}${rect(578, 426, 26, 84, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(410, 360, 70, 46, "#f5ead8", `stroke="${OUT}" stroke-width="3" transform="rotate(-6 445 383)"`)}
  ${rect(490, 356, 66, 46, "#f5ead8", `stroke="${OUT}" stroke-width="3" transform="rotate(5 523 379)"`)}
  ${line("M 432 376 H 458 M 430 388 H 460 M 502 372 H 534 M 504 384 H 530", OUT, 2)}
  ${circ(430, 480, 30, "#6d3d63", `stroke="${OUT}" stroke-width="4"`)}${circ(530, 480, 30, "#6d3d63", `stroke="${OUT}" stroke-width="4"`)}
  ${line("M 400 480 L 560 480", OUT, 4)}
  ${palm(140, 450, 0.85)}
  ${rect(80, 110, 130, 96, "#d9b48c", `stroke="${OUT}" stroke-width="4" rx="6"`)}${rect(96, 126, 98, 64, "#5c4b52", `stroke="${OUT}" stroke-width="3" rx="4"`)}`,
);

// 15. Interview
scenes["interview"] = wrap(
  `${sky("g", "#d9e4ec", "#f1f0ea")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(560, 40, 360, 250, "#9fc7dd", `stroke="${OUT}" stroke-width="6" rx="6"`)}
  ${citySkyline(290, "#6f8aa3", "#e8eef2")}
  ${rect(0, 360, W, 180, "#b89f80")}${rect(0, 360, W, 14, "#9b8365", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(100, 70, 140, 100, "#e8d7b5", `stroke="${OUT}" stroke-width="4" rx="6"`)}${rect(116, 86, 108, 68, "#1f6f78", `stroke="${OUT}" stroke-width="3" rx="4"`)}
  ${rect(270, 60, 150, 120, "#e8d7b5", `stroke="${OUT}" stroke-width="4" rx="6"`)}${[0, 1].map((r) => [0, 1].map((c) => rect(292 + c * 58, 80 + r * 44, 44, 28, ["#b5533c", "#c98a2b", "#3e6b4a", "#6d3d63"][(r + c) % 4], `stroke="${OUT}" stroke-width="3"`)).join("")).join("")}
  <g transform="translate(480 430)">
    ${rect(-190, -46, 380, 30, "#d9b48c", `stroke="${OUT}" stroke-width="5" rx="8"`)}
    ${rect(-160, -16, 26, 116, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}${rect(134, -16, 26, 116, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}
    ${rect(-90, -62, 120, 16, "#f5ead8", `stroke="${OUT}" stroke-width="3" transform="rotate(-4 -30 -54)"`)}
    ${rect(30, -58, 90, 14, "#f5ead8", `stroke="${OUT}" stroke-width="3" transform="rotate(4 75 -51)"`)}
    ${rect(-120, 44, 96, 110, "#27364f", `stroke="${OUT}" stroke-width="4" rx="10"`)}
    ${rect(24, 44, 96, 110, "#7a2e40", `stroke="${OUT}" stroke-width="4" rx="10"`)}
  </g>
  ${palm(880, 430, 0.7)}
  ${rect(60, 440, 120, 66, "#6d3d63", `stroke="${OUT}" stroke-width="4" rx="10"`)}`,
);

// Distinct wedding venues, honeymoon trips and closure scene.
scenes["wedding-gracefield-community-church"] = scenes["wedding"];
scenes["wedding-civic-square"] = wrap(
  `${sky("g", "#e8dcc8", "#cbb896")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(0, 0, W, 64, "#d9c7a5", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(0, 330, W, 210, "#9b7d5c")}${rect(0, 330, W, 14, "#7d6347", `stroke="${OUT}" stroke-width="3"`)}
  ${rect(560, 90, 300, 180, "#9fc7dd", `stroke="${OUT}" stroke-width="5" rx="6"`)}
  ${citySkyline(270, "#6f8aa3", "#e8eef2")}
  ${rect(220, 140, 220, 190, "#d9b48c", `stroke="${OUT}" stroke-width="5" rx="6"`)}
  ${rect(240, 160, 180, 150, "#f3e4c2", `stroke="${OUT}" stroke-width="4" rx="4"`)}
  ${line("M 260 190 H 400 M 260 220 H 400 M 260 250 H 360", OUT, 4)}
  ${rect(140, 420, 680, 34, "#8a5a3a", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${rect(170, 454, 26, 86, "#6d3f2c", `stroke="${OUT}" stroke-width="4"`)}${rect(764, 454, 26, 86, "#6d3f2c", `stroke="${OUT}" stroke-width="4"`)}
  ${rect(420, 372, 120, 34, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="4"`)}
  ${line("M 444 384 H 516 M 444 394 H 500", OUT, 3)}
  ${circ(330, 500, 12, "#e8c170", `stroke="${OUT}" stroke-width="3"`)}${circ(630, 500, 12, "#e8c170", `stroke="${OUT}" stroke-width="3"`)}
  ${palm(860, 430, 0.8)}`,
);
scenes["wedding-unity-community-park"] = wrap(
  `${sky("g", "#a8e0ef", "#e9f5d8")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(2)}
  ${circ(820, 92, 46, "#f7e08b", `stroke="${OUT}" stroke-width="4"`)}
  ${ground(340, "#7fb069", "#517a45")}
  ${tree(110, 430, 1.0)}
  ${tree(860, 430, 1.0)}
  <path d="M 330 420 Q 480 260 630 420" fill="none" stroke="#3e6b4a" stroke-width="14"/>
  ${Array.from({ length: 12 }, (_, i) => { const t = i / 11; const x = 330 + t * 300; const y = 420 - Math.sin(t * Math.PI) * 132; return circ(x, y, 18 + (i % 3) * 4, ["#ff9bb3", "#f5ead8", "#e8c170"][i % 3], `stroke="${OUT}" stroke-width="3"`) + circ(x + 8, y - 8, 7, "#7fb069", `stroke="${OUT}" stroke-width="2"`); }).join("")}
  ${[0, 1, 2, 3].map((i) => `<g><rect x="${60 + i * 54}" y="446" width="46" height="54" rx="10" fill="#f5ead8" stroke="${OUT}" stroke-width="4"/><rect x="${60 + i * 54}" y="492" width="46" height="8" fill="#e8c170" stroke="${OUT}" stroke-width="2"/></g>`).join("")}
  <path d="M 462 420 L 402 540 L 558 540 L 498 420 Z" fill="#fff7ea" stroke="${OUT}" stroke-width="4"/>`,
);
scenes["honeymoon-nairobi"] = wrap(
  `${sky("g", "#f2b46a", "#fbe6b8")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(1, "#fff2dc")}
  ${circ(760, 130, 62, "#ffe49a", `stroke="${OUT}" stroke-width="4"`)}
  ${citySkyline(300, "#8a7a62", "#ffe7a3")}
  ${ground(340, "#d9b46d", "#a37f43")}
  ${tree(170, 400, 1.1, "#7d9a55", "#5c7840")}
  <g transform="translate(495 430) scale(1.12)">
    <rect x="-52" y="28" width="11" height="42" rx="4" fill="#c9a25c" stroke="${OUT}" stroke-width="3"/>
    <rect x="-10" y="28" width="11" height="42" rx="4" fill="#c9a25c" stroke="${OUT}" stroke-width="3"/>
    <rect x="28" y="28" width="11" height="42" rx="4" fill="#c9a25c" stroke="${OUT}" stroke-width="3"/>
    <ellipse cx="0" cy="0" rx="62" ry="32" fill="#e8c170" stroke="${OUT}" stroke-width="4"/>
    <path d="M 48 -6 Q 58 -54 72 -66 Q 90 -70 96 -50 Q 84 -44 78 -18" fill="#e8c170" stroke="${OUT}" stroke-width="4"/>
    <circle cx="86" cy="-52" r="14" fill="#e8c170" stroke="${OUT}" stroke-width="4"/>
    <ellipse cx="-32" cy="-6" rx="11" ry="7" fill="#a8793c"/>
    <ellipse cx="0" cy="8" rx="10" ry="6" fill="#a8793c"/>
    <ellipse cx="30" cy="-4" rx="9" ry="6" fill="#a8793c"/>
  </g>
  <g transform="translate(320 440)">
    ${rect(-90, -20, 180, 30, "#9c6a43", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${rect(-70, -56, 90, 42, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${circ(-44, 12, 16, "#3a3d45", `stroke="${OUT}" stroke-width="3"`)}${circ(44, 12, 16, "#3a3d45", `stroke="${OUT}" stroke-width="3"`)}
  </g>`,
);
scenes["honeymoon-cape-town"] = wrap(
  `${sky("g", "#8ec9e8", "#f7e6c8")}`,
  `${sky("sea", "#2f7fa0", "#67b8c7")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(2)}
  ${circ(790, 100, 50, "#ffe08a", `stroke="${OUT}" stroke-width="4"`)}
  <path d="M 120 300 L 300 150 L 480 190 L 640 158 L 820 300 Z" fill="#7a8f77" stroke="${OUT}" stroke-width="4"/>
  <path d="M 260 170 L 320 150 L 360 200 L 300 220 Z" fill="#e9e2d0" opacity="0.55"/>
  <rect x="0" y="300" width="${W}" height="120" fill="url(#sea)"/>
  ${[0, 1, 2, 3].map((i) => path(`M ${20 + i * 230} ${350 + (i % 2) * 24} q 70 -16 140 0`, "none", `stroke="#ffffff" stroke-width="4" opacity="0.55"`)).join("")}
  ${ground(400, "#e8c98f", "#b5925c")}
  ${palm(120, 450, 0.95)}
  <g transform="translate(520 440)">
    ${path("M -150 40 H 150 L 120 66 H -120 Z", "#9c6a43", `stroke="${OUT}" stroke-width="4"`)}
    ${rect(-130, -20, 100, 60, "#1f6f78", `stroke="${OUT}" stroke-width="4" rx="10"`)}
    ${rect(30, -20, 100, 60, "#b5533c", `stroke="${OUT}" stroke-width="4" rx="10"`)}
    ${circ(0, 44, 14, "#f5ead8", `stroke="${OUT}" stroke-width="3"`)}
  </g>`,
);
scenes["honeymoon-paris"] = wrap(
  `${sky("g", "#f7c9a8", "#fbe7d4")}`,
  `${sky("sea", "#5a86a8", "#9fc0cf")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${clouds(4, "#fff3e6")}
  ${circ(820, 108, 50, "#ffe08a", `stroke="${OUT}" stroke-width="4"`)}
  <g transform="translate(480 432)">
    ${path("M -96 0 C -64 -104, -42 -196, -20 -306 L 20 -306 C 42 -196, 64 -104, 96 0 L 58 0 C 46 -88, 32 -158, 18 -214 L -18 -214 C -32 -158, -46 -88, -58 0 Z", "#8a6f5c", `stroke="${OUT}" stroke-width="5" stroke-linejoin="round"`)}
    ${path("M -64 -66 H 64 M -46 -140 H 46 M -26 -226 H 26", "none", `stroke="${OUT}" stroke-width="6"`)}
    ${path("M -78 -10 Q 0 24 78 -10", "none", `stroke="${OUT}" stroke-width="6"`)}
    ${line("M 0 -306 V -392", OUT, 4)}
    ${circ(0, -330, 11, "#e8c170", `stroke="${OUT}" stroke-width="3"`)}
  </g>
  <rect x="0" y="330" width="${W}" height="110" fill="url(#sea)"/>
  ${ground(430, "#d9b48c", "#a37f43")}
  ${tree(110, 440, 0.85, "#6f9a6a", "#4f7f55")}
  <g transform="translate(250 440)">
    ${line("M -70 40 V -10", OUT, 5)}${line("M 70 40 V -10", OUT, 5)}
    ${rect(-86, -20, 172, 26, "#f5ead8", `stroke="${OUT}" stroke-width="4" rx="6"`)}
    ${circ(-38, -38, 16, "#e8c170", `stroke="${OUT}" stroke-width="3"`)}
    ${circ(38, -38, 16, "#d76a5a", `stroke="${OUT}" stroke-width="3"`)}
    ${rect(-34, -70, 68, 30, "#f5ead8", `stroke="${OUT}" stroke-width="3" rx="4" transform="rotate(-6)"`)}
  </g>`,
);
scenes["closure-talk"] = wrap(
  `${sky("g", "#e7d4c4", "#f4e7d2")}`,
  `<rect width="${W}" height="${H}" fill="url(#g)"/>
  ${rect(620, 70, 260, 220, "#bfe0ea", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${clouds(1, "#ffffff")}
  ${rect(744, 70, 14, 220, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}${rect(620, 176, 260, 14, "#d9c08c", `stroke="${OUT}" stroke-width="3"`)}
  ${ground(360, "#b89f80", "#8a7257")}
  ${rect(300, 390, 360, 30, "#d9b48c", `stroke="${OUT}" stroke-width="5" rx="8"`)}
  ${rect(330, 420, 26, 96, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}${rect(604, 420, 26, 96, "#a06a4c", `stroke="${OUT}" stroke-width="4"`)}
  ${circ(400, 368, 26, "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}${line("M 400 394 V 414", OUT, 4)}${circ(400, 414, 12, "#f5ead8", `stroke="${OUT}" stroke-width="3"`)}
  ${circ(560, 368, 26, "#f5ead8", `stroke="${OUT}" stroke-width="4"`)}${line("M 560 394 V 414", OUT, 4)}${circ(560, 414, 12, "#f5ead8", `stroke="${OUT}" stroke-width="3"`)}
  ${line("M 386 356 q 10 -16 0 -30 M 574 356 q -10 -16 0 -30", "#ffffff", 4, 'opacity="0.7"')}
  <g transform="translate(150 400)">
    ${rect(-40, 60, 80, 70, "#b5533c", `stroke="${OUT}" stroke-width="4" rx="10"`)}
    ${path("M 0 60 Q -36 10 -34 -36 Q -10 -30 0 -4 Q 10 -52 40 -62 Q 42 -8 4 60 Z", "#5d8f58", `stroke="${OUT}" stroke-width="4"`)}
  </g>
  ${rect(80, 110, 130, 96, "#d9b48c", `stroke="${OUT}" stroke-width="4" rx="6"`)}${rect(96, 126, 98, 64, "#e8d7b5", `stroke="${OUT}" stroke-width="3" rx="4"`)}`,
);
delete scenes["wedding"];
delete scenes["honeymoon"];

for (const [name, svg] of Object.entries(scenes)) {
  writeFileSync(resolve(dir, `${name}.svg`), svg);
  console.log(`wrote ${name}.svg`);
}
