/**
 * Gera as imagens e PDFs do perfil fictício (public/demo/). Tudo desenhado por código,
 * sem fotografias nem dados de pessoas reais.
 *
 *   node scripts/generate-demo-assets.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const OUT = "public/demo";
const FONT = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif";

// ---------- utilidades ----------
const rng = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const rect = (x, y, w, h, r, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const text = (x, y, s, size, fill, weight = 500, anchor = "start", extra = "") =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
const circle = (cx, cy, r, fill, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;

const svg = (body, defs = "", w = 1200, h = 675) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">\n<defs>${defs}</defs>\n${body}\n</svg>\n`;

const smooth = (pts) => {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
};

const theme = (hue, dark = true) => ({
  hue,
  dark,
  bg: dark ? hsl(222, 28, 9) : hsl(hue, 25, 96),
  panel: dark ? hsl(222, 24, 14) : "#ffffff",
  panel2: dark ? hsl(222, 22, 18) : hsl(hue, 20, 93),
  line: dark ? hsl(222, 18, 24) : hsl(hue, 15, 87),
  text: dark ? hsl(210, 20, 94) : hsl(222, 30, 14),
  muted: dark ? hsl(215, 14, 58) : hsl(220, 12, 46),
  accent: hsl(hue, 80, dark ? 58 : 42),
  accent2: hsl((hue + 40) % 360, 75, dark ? 62 : 48),
  soft: hsl(hue, 80, dark ? 58 : 42, 0.16),
});

const backdrop = (t, id) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hsl(t.hue, 55, t.dark ? 18 : 80)}"/><stop offset="1" stop-color="${hsl((t.hue + 50) % 360, 50, t.dark ? 9 : 90)}"/></linearGradient>`;

const browser = (t, title, inner, url = "app.example.dev") =>
  `${rect(0, 0, 1200, 675, 0, "url(#bg)")}
${rect(60, 44, 1080, 590, 18, t.bg, `stroke="${t.line}" stroke-width="1.5"`)}
${rect(60, 44, 1080, 46, 18, t.panel)}${rect(60, 70, 1080, 20, 0, t.panel)}
${circle(90, 67, 6, "#ff6b6b")}${circle(112, 67, 6, "#ffd166")}${circle(134, 67, 6, "#4ade80")}
${rect(430, 55, 340, 24, 12, t.panel2)}${text(600, 72, url, 12, t.muted, 500, "middle")}
<g clip-path="url(#win)">${inner}</g>`;
const winClip = `<clipPath id="win"><rect x="60" y="90" width="1080" height="544" rx="0"/></clipPath><clipPath id="winr"><rect x="60" y="44" width="1080" height="590" rx="18"/></clipPath>`;

// ---------- ecrãs ----------
const sidebar = (t, name, items, active = 0) => {
  let s = rect(60, 90, 210, 544, 0, t.panel) + rect(84, 112, 28, 28, 8, t.accent) + text(124, 132, name, 17, t.text, 700);
  items.forEach((it, i) => {
    const y = 170 + i * 44;
    if (i === active) s += rect(76, y - 6, 178, 36, 10, t.soft);
    s += rect(92, y + 3, 14, 14, 4, i === active ? t.accent : t.muted, `opacity="${i === active ? 1 : 0.5}"`);
    s += text(120, y + 15, it, 14, i === active ? t.text : t.muted, i === active ? 600 : 500);
  });
  return s;
};

const lineChart = (t, x, y, w, h, seed, title) => {
  const r = rng(seed);
  const pts = Array.from({ length: 9 }, (_, i) => [x + 24 + (i * (w - 48)) / 8, y + h - 36 - (0.25 + 0.6 * r()) * (h - 90)]);
  const gid = `g${seed}`;
  return `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></linearGradient>
${rect(x, y, w, h, 14, t.panel, `stroke="${t.line}"`)}${text(x + 24, y + 34, title, 15, t.text, 600)}
${[0, 1, 2, 3].map((i) => `<line x1="${x + 24}" x2="${x + w - 24}" y1="${y + 56 + i * ((h - 96) / 3)}" y2="${y + 56 + i * ((h - 96) / 3)}" stroke="${t.line}"/>`).join("")}
<path d="${smooth(pts)} L${pts.at(-1)[0]},${y + h - 36} L${pts[0][0]},${y + h - 36} Z" fill="url(#${gid})"/>
<path d="${smooth(pts)}" fill="none" stroke="${t.accent}" stroke-width="3" stroke-linecap="round"/>
${pts.map((p) => circle(p[0], p[1], 4, t.panel, `stroke="${t.accent}" stroke-width="2"`)).join("")}`;
};

const barChart = (t, x, y, w, h, seed, title) => {
  const r = rng(seed);
  const n = 10;
  const bw = (w - 48) / n;
  return `${rect(x, y, w, h, 14, t.panel, `stroke="${t.line}"`)}${text(x + 24, y + 34, title, 15, t.text, 600)}
${Array.from({ length: n }, (_, i) => {
  const bh = (0.2 + 0.7 * r()) * (h - 90);
  return rect(x + 24 + i * bw + 4, y + h - 28 - bh, bw - 8, bh, 5, i % 3 === 0 ? t.accent : t.accent2, `opacity="${i % 3 === 0 ? 1 : 0.55}"`);
}).join("")}`;
};

const kpis = (t, x, y, w, vals) =>
  vals
    .map((v, i) => {
      const cw = (w - 16 * (vals.length - 1)) / vals.length;
      const cx = x + i * (cw + 16);
      return `${rect(cx, y, cw, 96, 14, t.panel, `stroke="${t.line}"`)}${text(cx + 20, y + 30, v[0], 13, t.muted, 500)}${text(cx + 20, y + 66, v[1], 28, t.text, 700)}${text(cx + cw - 20, y + 66, v[2], 13, v[2].startsWith("-") ? "#f87171" : "#4ade80", 600, "end")}`;
    })
    .join("");

const table = (t, x, y, w, rows, head) => {
  let s = rect(x, y, w, 40 + rows.length * 42, 14, t.panel, `stroke="${t.line}"`);
  const cols = head.length;
  head.forEach((h, i) => (s += text(x + 24 + (i * (w - 48)) / cols, y + 28, h, 12, t.muted, 600)));
  rows.forEach((row, ri) => {
    const ry = y + 40 + ri * 42;
    s += `<line x1="${x + 16}" x2="${x + w - 16}" y1="${ry}" y2="${ry}" stroke="${t.line}"/>`;
    row.forEach((c, i) => {
      if (i === cols - 1) s += rect(x + 24 + (i * (w - 48)) / cols, ry + 11, 74, 22, 11, t.soft) + text(x + 61 + (i * (w - 48)) / cols, ry + 27, c, 12, t.accent, 600, "middle");
      else s += text(x + 24 + (i * (w - 48)) / cols, ry + 27, c, 14, i === 0 ? t.text : t.muted, i === 0 ? 600 : 500);
    });
  });
  return s;
};

const screens = {
  dashboard: (t, p) =>
    sidebar(t, p.name, ["Overview", "Reports", "Customers", "Revenue", "Settings"], 0) +
    text(300, 134, "Overview", 26, t.text, 700) + rect(880, 110, 230, 36, 18, t.panel2) + text(906, 133, "Search…", 13, t.muted) +
    kpis(t, 300, 162, 810, [["Active users", "12.4k", "+8.2%"], ["Revenue", "€48.9k", "+12%"], ["Conversion", "3.8%", "+0.6%"], ["Churn", "1.2%", "-0.3%"]]) +
    lineChart(t, 300, 276, 500, 238, 11, "Weekly activity") + barChart(t, 816, 276, 294, 238, 7, "By channel") +
    table(t, 300, 530, 810, [["Northwind", "€12,400"]].map((r) => [r[0], "Pro", r[1], "Active"]), ["Account", "Plan", "MRR", "Status"]),
  table: (t, p) =>
    sidebar(t, p.name, ["Overview", "Reports", "Customers", "Revenue", "Settings"], 2) +
    text(300, 134, "Customers", 26, t.text, 700) + rect(940, 110, 170, 36, 18, t.accent) + text(1025, 133, "+ New customer", 13, "#fff", 600, "middle") +
    table(t, 300, 170, 810, ["Northwind", "Globex Labs", "Initech", "Umbrella Co", "Hooli", "Stark Retail", "Wayne Foods", "Acme Corp"].map((n, i) => [n, ["Pro", "Team", "Starter"][i % 3], `€${(3 + i * 1.7).toFixed(1)}k`, i % 4 === 3 ? "Trial" : "Active"]), ["Account", "Plan", "MRR", "Status"]),
  kanban: (t, p) => {
    const cols = ["Backlog", "In progress", "Review", "Done"];
    let s = sidebar(t, p.name, ["Board", "Roadmap", "Team", "Releases", "Settings"], 0) + text(300, 134, "Sprint 14", 26, t.text, 700);
    cols.forEach((c, i) => {
      const x = 300 + i * 207;
      s += rect(x, 160, 193, 460, 14, t.panel2) + text(x + 16, 190, c, 14, t.text, 700);
      for (let k = 0; k < 4 - (i % 2); k++) {
        const y = 210 + k * 100;
        s += rect(x + 12, y, 169, 86, 10, t.panel, `stroke="${t.line}"`) + rect(x + 24, y + 14, 90 - k * 8, 8, 4, t.text, `opacity=".75"`) + rect(x + 24, y + 32, 120, 6, 3, t.muted, `opacity=".5"`) + rect(x + 24, y + 62, 38, 14, 7, [t.accent, t.accent2, "#f59e0b", "#22c55e"][(i + k) % 4], `opacity=".85"`) + circle(x + 156, y + 68, 10, t.accent2);
      }
    });
    return s;
  },
  settings: (t, p) => {
    let s = sidebar(t, p.name, ["Overview", "Reports", "Customers", "Revenue", "Settings"], 4) + text(300, 134, "Settings", 26, t.text, 700);
    s += rect(300, 160, 810, 210, 14, t.panel, `stroke="${t.line}"`) + text(324, 196, "Workspace", 16, t.text, 700);
    [["Name", "Lumen Labs"], ["Domain", "lumen.example.dev"], ["Timezone", "Europe/Lisbon"]].forEach((f, i) => {
      s += text(324, 232 + i * 44, f[0], 12, t.muted, 600) + rect(450, 214 + i * 44, 330, 30, 8, t.panel2, `stroke="${t.line}"`) + text(466, 234 + i * 44, f[1], 13, t.text);
    });
    s += rect(300, 388, 810, 232, 14, t.panel, `stroke="${t.line}"`) + text(324, 424, "Notifications", 16, t.text, 700);
    ["Weekly digest", "Anomaly alerts", "Billing updates", "Product news"].forEach((n, i) => {
      const y = 456 + i * 40;
      s += text(324, y + 6, n, 14, t.text) + rect(1030, y - 12, 52, 26, 13, i % 3 === 1 ? t.line : t.accent) + circle(i % 3 === 1 ? 1043 : 1069, y + 1, 10, "#fff");
    });
    return s;
  },
  chat: (t, p) => {
    let s = rect(60, 90, 300, 544, 0, t.panel) + text(84, 130, p.name, 20, t.text, 700);
    ["Design crit", "Hack night", "Study group", "Film club", "Open mic"].forEach((n, i) => {
      const y = 160 + i * 74;
      if (i === 0) s += rect(72, y, 276, 64, 12, t.soft);
      s += circle(106, y + 32, 20, [t.accent, t.accent2, "#f59e0b", "#ec4899", "#22c55e"][i]) + text(140, y + 28, n, 15, t.text, 600) + text(140, y + 48, "Sounds great, see you there!", 12, t.muted);
    });
    s += text(392, 130, "Design crit", 20, t.text, 700) + text(392, 152, "24 members · 6 online", 12, t.muted);
    [[0, "Anyone up for a quick critique at 5?"], [1, "Yes! Bringing the new prototype."], [0, "Perfect — room B12, see you there."], [1, "I’ll book the projector too."]].forEach((m, i) => {
      const y = 190 + i * 84;
      const w = 20 + m[1].length * 8.2;
      const x = m[0] ? 1110 - w : 392;
      s += rect(x, y, w, 52, 16, m[0] ? t.accent : t.panel, m[0] ? "" : `stroke="${t.line}"`) + text(x + 18, y + 32, m[1], 14, m[0] ? "#fff" : t.text);
    });
    s += rect(392, 560, 718, 50, 25, t.panel, `stroke="${t.line}"`) + text(420, 591, "Write a message…", 14, t.muted) + circle(1084, 585, 18, t.accent);
    return s;
  },
  terminal: (t, p) => {
    const lines = [
      ["$ crate init my-service", t.text], ["✔ Created crate.toml", "#4ade80"], ["$ crate add serde tokio --features full", t.text], ["  Resolving dependencies…", t.muted], ["✔ Added 2 packages in 0.4s", "#4ade80"],
      ["$ crate build --release", t.text], ["  Compiling my-service v0.1.0", t.muted], ["  Linking  ▰▰▰▰▰▰▰▰▰▱  92%", t.accent], ["✔ Finished release in 3.1s", "#4ade80"], ["$ crate publish --dry-run", t.text], ["  ⚠ 1 warning: missing description", "#f59e0b"], ["  Packaged 14 files (82.4 KiB)", t.muted], ["$ █", t.text],
    ];
    return rect(60, 90, 1080, 544, 0, hsl(222, 30, 7)) + lines.map((l, i) => `<text x="96" y="${132 + i * 34}" font-family="Consolas, 'Courier New', monospace" font-size="18" fill="${l[1]}">${esc(l[0])}</text>`).join("") + text(1100, 616, p.name, 13, t.muted, 600, "end");
  },
  map: (t, p) => {
    const r = rng(5);
    let s = rect(60, 90, 1080, 544, 0, t.dark ? hsl(215, 28, 13) : hsl(hueOf(t), 25, 90));
    for (let i = 0; i < 26; i++) s += `<path d="M${60 + r() * 1080},${90 + r() * 544} q${(r() - 0.5) * 260},${(r() - 0.5) * 200} ${(r() - 0.5) * 360},${(r() - 0.5) * 220}" stroke="${t.line}" stroke-width="${1 + r() * 3}" fill="none" opacity=".8"/>`;
    const pts = [[170, 520], [320, 430], [470, 470], [620, 330], [790, 360], [940, 210]];
    s += `<path d="${smooth(pts)}" stroke="${t.accent}" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="1 0"/>`;
    pts.forEach((pt, i) => (s += circle(pt[0], pt[1], i === 0 || i === 5 ? 12 : 7, i === 5 ? t.accent2 : t.panel, `stroke="${t.accent}" stroke-width="3"`)));
    s += rect(90, 120, 330, 120, 16, t.panel, `stroke="${t.line}"`) + text(114, 156, "Ridge Loop", 20, t.text, 700) + text(114, 182, "12.4 km · 640 m ascent", 13, t.muted) + rect(114, 198, 110, 28, 14, t.soft) + text(169, 217, "Moderate", 12, t.accent, 600, "middle");
    return s;
  },
  schedule: (t, p) => {
    let s = sidebar(t, p.name, ["Schedule", "Staff", "Shifts", "Reports", "Settings"], 0) + text(300, 134, "Week 38", 26, t.text, 700);
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    days.forEach((d, i) => (s += text(380 + i * 106, 176, d, 13, t.muted, 600, "middle")));
    const r = rng(3);
    ["Ana", "Bruno", "Carla", "Duarte", "Eva", "Filipe"].forEach((n, ri) => {
      const y = 196 + ri * 68;
      s += text(300, y + 38, n, 14, t.text, 600);
      days.forEach((_, ci) => {
        if (r() > 0.28) s += rect(332 + ci * 106, y + 8, 98, 52, 10, [t.accent, t.accent2, "#f59e0b", "#22c55e"][(ri + ci) % 4], `opacity=".85"`) + text(381 + ci * 106, y + 40, ["Morning", "Evening", "Night", "On call"][(ri + ci) % 4], 12, "#fff", 700, "middle");
        else s += rect(332 + ci * 106, y + 8, 98, 52, 10, t.panel2, `stroke="${t.line}" stroke-dasharray="4 4"`);
      });
    });
    return s;
  },
};
const hueOf = (t) => t.hue;

const phone = (t, x, y, content) =>
  `${rect(x, y, 270, 540, 40, "#0b0f1a", `stroke="${t.line}" stroke-width="3"`)}${rect(x + 10, y + 10, 250, 520, 32, t.bg)}${rect(x + 90, y + 18, 90, 22, 11, "#0b0f1a")}<g clip-path="url(#ph${x})"><clipPath id="ph${x}"><rect x="${x + 10}" y="${y + 10}" width="250" height="520" rx="32"/></clipPath>${content(x + 10, y + 10)}</g>`;

const mobile = (t, p, kind) => {
  const trail = (x, y) =>
    rect(x, y, 250, 520, 0, t.bg) + text(x + 22, y + 78, "Discover", 24, t.text, 700) + [0, 1, 2].map((i) => rect(x + 16, y + 100 + i * 128, 218, 116, 16, t.panel, `stroke="${t.line}"`) + rect(x + 28, y + 112 + i * 128, 94, 92, 12, [t.accent, t.accent2, hsl((t.hue + 90) % 360, 70, 55)][i]) + text(x + 134, y + 138 + i * 128, ["Ridge Loop", "Pine Valley", "Coast Path"][i], 14, t.text, 700) + text(x + 134, y + 160 + i * 128, ["12.4 km", "8.1 km", "15.7 km"][i], 12, t.muted) + rect(x + 134, y + 176 + i * 128, 60, 22, 11, t.soft) + text(x + 164, y + 191 + i * 128, ["Hard", "Easy", "Mod."][i], 11, t.accent, 700, "middle")).join("");
  const route = (x, y) => {
    let s = rect(x, y, 250, 520, 0, hsl(t.hue, 30, t.dark ? 14 : 88));
    const r = rng(9);
    for (let i = 0; i < 14; i++) s += `<path d="M${x + r() * 250},${y + r() * 520} q${(r() - 0.5) * 120},${(r() - 0.5) * 160} ${(r() - 0.5) * 160},${(r() - 0.5) * 200}" stroke="${t.line}" stroke-width="${1 + r() * 3}" fill="none"/>`;
    const pts = [[x + 40, y + 420], [x + 100, y + 330], [x + 80, y + 240], [x + 160, y + 170], [x + 200, y + 90]];
    return s + `<path d="${smooth(pts)}" stroke="${t.accent}" stroke-width="5" fill="none" stroke-linecap="round"/>` + pts.map((q, i) => circle(q[0], q[1], i === 4 ? 10 : 6, i === 4 ? t.accent2 : t.panel, `stroke="${t.accent}" stroke-width="3"`)).join("") + rect(x + 16, y + 430, 218, 80, 18, t.panel) + text(x + 34, y + 462, "5.2 km", 22, t.text, 700) + text(x + 34, y + 488, "1h 12m · 380 m", 12, t.muted) + rect(x + 160, y + 450, 58, 40, 14, t.accent) + text(x + 189, y + 476, "Go", 14, "#fff", 700, "middle");
  };
  const stats = (x, y) =>
    rect(x, y, 250, 520, 0, t.bg) + circle(x + 125, y + 110, 44, t.accent) + text(x + 125, y + 120, "AM", 26, "#fff", 700, "middle") + text(x + 125, y + 186, "Alex Moreira", 18, t.text, 700, "middle") + text(x + 125, y + 208, "Level 12 · Explorer", 12, t.muted, 500, "middle") + [["142", "km"], ["28", "trails"], ["9", "badges"]].map((v, i) => text(x + 42 + i * 83, y + 262, v[0], 22, t.text, 700, "middle") + text(x + 42 + i * 83, y + 282, v[1], 11, t.muted, 500, "middle")).join("") + [0, 1, 2].map((i) => rect(x + 16, y + 310 + i * 64, 218, 54, 14, t.panel, `stroke="${t.line}"`) + circle(x + 44, y + 337 + i * 64, 14, t.soft) + rect(x + 68, y + 326 + i * 64, 110, 8, 4, t.text, `opacity=".7"`) + rect(x + 68, y + 344 + i * 64, 70, 6, 3, t.muted, `opacity=".5"`)).join("");
  const order = { a: [trail, route, stats], b: [route, stats, trail], c: [stats, trail, route] }[kind];
  return phone(t, 100, 70, order[0]) + phone(t, 465, 70, order[1]) + phone(t, 830, 70, order[2]);
};

const game = (t, p, variant) => {
  const r = rng(21 + variant);
  let s = `<linearGradient id="sky${variant}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(variant ? 255 : 200, 70, variant ? 24 : 62)}"/><stop offset="1" stop-color="${hsl(variant ? 300 : 40, 70, variant ? 40 : 82)}"/></linearGradient>${rect(0, 0, 1200, 675, 0, `url(#sky${variant})`)}`;
  for (let i = 0; i < 40; i++) s += rect(r() * 1200, r() * 300, 4, 4, 1, "#fff", `opacity="${0.3 + r() * 0.7}"`);
  s += circle(940, 130, 58, variant ? "#fde68a" : "#fff7ae", `opacity=".95"`);
  const px = 24;
  for (let x = 0; x < 1200; x += px) {
    const h = 5 + Math.round(2 * Math.sin(x / 140));
    for (let y = 0; y < h; y++) s += rect(x, 675 - (y + 1) * px, px, px, 0, y === h - 1 ? hsl(110, 55, 42) : y < 2 ? hsl(25, 40, 28) : hsl(25, 38, 36));
  }
  [140, 420, 760, 1020].forEach((x, i) => {
    const gy = 675 - (5 + Math.round(2 * Math.sin(x / 140))) * px;
    s += rect(x, gy - 80, 28, 80, 0, hsl(25, 40, 24)) + rect(x - 36, gy - 150, 100, 80, 0, hsl(120, 50, 32)) + rect(x - 18, gy - 190, 64, 50, 0, hsl(120, 55, 38));
    if (i % 2 === 0) for (let k = 0; k < 4; k++) s += rect(x - 30 + k * 22, gy - 130 + (k % 2) * 20, 12, 12, 6, hsl(0, 80, 58));
  });
  const gy = 675 - (5 + Math.round(2 * Math.sin(500 / 140))) * px;
  s += rect(500, gy - 72, 48, 48, 0, "#f3d5b5") + rect(500, gy - 84, 48, 18, 0, hsl(20, 60, 25)) + rect(506, gy - 24, 14, 24, 0, "#3b5bdb") + rect(528, gy - 24, 14, 24, 0, "#3b5bdb") + rect(500, gy - 48, 48, 26, 0, "#e03131") + rect(512, gy - 60, 8, 8, 0, "#1b1b1b") + rect(530, gy - 60, 8, 8, 0, "#1b1b1b");
  s += rect(24, 24, 270, 56, 14, "rgba(0,0,0,.45)") + text(48, 60, "🍎 24   ⭐ 1,280", 22, "#fff", 700) + rect(906, 24, 270, 56, 14, "rgba(0,0,0,.45)") + text(1041, 60, variant ? "Night orchard · Lv 7" : "Spring orchard · Lv 3", 17, "#fff", 700, "middle");
  return s;
};

// ---------- composição por tipo ----------
const make = (kind, hue, dark, name, variant = "a") => {
  const t = theme(hue, dark);
  const p = { name };
  const defs = backdrop(t, "bg") + winClip;
  if (kind === "mobile") return svg(rect(0, 0, 1200, 675, 0, "url(#bg)") + mobile(t, p, variant), defs);
  if (kind === "game") return svg(game(t, p, variant === "b" ? 1 : 0), "");
  if (kind === "terminal") return svg(browser(t, name, screens.terminal(t, p), "terminal — codecrate"), defs);
  return svg(browser(t, name, screens[kind](t, p), `${name.toLowerCase().replace(/\s+/g, "")}.example.dev`), defs);
};

const PROJECTS = {
  "lumen-analytics-dashboard": { hue: 215, dark: true, name: "Lumen", shots: [["dashboard"], ["table"], ["kanban"], ["settings"]] },
  "trailmate-hiking-app": { hue: 150, dark: false, name: "Trailmate", shots: [["mobile", "a"], ["map"], ["mobile", "b"], ["mobile", "c"]] },
  "campus-pulse": { hue: 330, dark: true, name: "Campus Pulse", shots: [["chat"], ["mobile", "c"], ["dashboard"]] },
  "pixel-orchard": { hue: 100, dark: true, name: "Pixel Orchard", shots: [["game", "a"], ["game", "b"], ["game", "a"]] },
  "codecrate-cli": { hue: 35, dark: true, name: "CodeCrate", shots: [["terminal"], ["terminal"]] },
  "meridian-scheduler": { hue: 190, dark: false, name: "Meridian", shots: [["schedule"], ["table"], ["settings"]] },
  "folio-cms": { hue: 265, dark: true, name: "Folio", shots: [["settings"], ["dashboard"], ["kanban"]] },
};

mkdirSync(OUT, { recursive: true });
for (const [id, cfg] of Object.entries(PROJECTS)) {
  const dir = path.join(OUT, id);
  mkdirSync(dir, { recursive: true });
  cfg.shots.forEach(([kind, variant], i) => {
    // pequenas variações de matiz para as imagens da galeria não parecerem cópias
    const hue = (cfg.hue + (i % 2 ? 8 : 0)) % 360;
    writeFileSync(path.join(dir, `${i + 1}.svg`), make(kind, hue, cfg.dark, cfg.name, variant));
  });
}

// ---------- foto de perfil (ilustração) ----------
const avatar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600" role="img">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#6366f1"/></linearGradient>
<linearGradient id="shirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#0f172a"/></linearGradient>
<radialGradient id="glow" cx=".3" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<clipPath id="c"><rect width="600" height="600" rx="0"/></clipPath>
</defs>
<g clip-path="url(#c)">
<rect width="600" height="600" fill="url(#bg)"/><rect width="600" height="600" fill="url(#glow)"/>
<circle cx="470" cy="120" r="120" fill="#fff" opacity=".07"/><circle cx="90" cy="520" r="160" fill="#fff" opacity=".06"/>
<path d="M60 620c0-130 100-200 240-200s240 70 240 200z" fill="url(#shirt)"/>
<path d="M240 430l60 70 60-70" fill="#f8fafc" opacity=".95"/><path d="M262 428l38 46 38-46" fill="#0f172a" opacity=".25"/>
<rect x="262" y="360" width="76" height="86" rx="30" fill="#b9825a"/><path d="M262 408c24 22 52 22 76 0v22c-24 22-52 22-76 0z" fill="#a06d49" opacity=".55"/>
<ellipse cx="300" cy="280" rx="92" ry="108" fill="#c68f64"/>
<ellipse cx="208" cy="290" rx="16" ry="26" fill="#bb8259"/><ellipse cx="392" cy="290" rx="16" ry="26" fill="#bb8259"/>
<path d="M205 268c-6-92 44-148 98-148 66 0 102 52 92 148-18-40-40-66-72-72-34 24-78 32-118 72z" fill="#2a1d18"/>
<path d="M214 250c20-58 70-86 128-70 40 12 56 40 52 78-30-42-60-60-96-56-34 4-62 22-84 48z" fill="#3a2a22"/>
<g fill="none" stroke="#0f172a" stroke-width="7"><rect x="226" y="268" width="62" height="46" rx="18"/><rect x="312" y="268" width="62" height="46" rx="18"/><path d="M288 288h24"/></g>
<rect x="226" y="268" width="62" height="46" rx="18" fill="#fff" opacity=".12"/><rect x="312" y="268" width="62" height="46" rx="18" fill="#fff" opacity=".12"/>
<circle cx="258" cy="291" r="7" fill="#1a1210"/><circle cx="344" cy="291" r="7" fill="#1a1210"/><circle cx="260" cy="289" r="2.2" fill="#fff"/><circle cx="346" cy="289" r="2.2" fill="#fff"/>
<path d="M232 252c14-9 36-9 50 0M318 252c14-9 36-9 50 0" stroke="#2a1d18" stroke-width="7" stroke-linecap="round" fill="none"/>
<path d="M300 296c-4 18-8 28-2 34 6 4 12 2 14-2" stroke="#a26a45" stroke-width="5" stroke-linecap="round" fill="none"/>
<path d="M258 340c26 26 58 26 84 0" stroke="#7a3d2e" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M270 344c20 14 40 14 60 0" fill="#fff" opacity=".9"/>
<ellipse cx="236" cy="334" rx="16" ry="9" fill="#e0805c" opacity=".35"/><ellipse cx="364" cy="334" rx="16" ry="9" fill="#e0805c" opacity=".35"/>
</g></svg>
`;
writeFileSync(path.join(OUT, "avatar.svg"), avatar);

// ---------- PDFs ----------
const css = `body{font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#1e293b;margin:0;padding:0}
.page{padding:46px 54px;page-break-after:always}h1{font-size:34px;margin:0 0 4px}h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#0f766e;border-bottom:2px solid #99f6e4;padding-bottom:4px;margin:26px 0 10px}
.sub{color:#475569;font-size:15px;margin-bottom:6px}.row{display:flex;justify-content:space-between;font-weight:600;margin-top:10px}.muted{color:#64748b;font-weight:400}p,li{font-size:12.5px;line-height:1.55;margin:4px 0}ul{padding-left:18px;margin:4px 0}.tags span{display:inline-block;background:#ecfeff;color:#0e7490;border-radius:999px;padding:3px 10px;margin:2px 4px 2px 0;font-size:11.5px;font-weight:600}`;
const cvHtml = `<html><head><style>${css}</style></head><body><div class="page">
<h1>Alex Moreira</h1><div class="sub">Full-Stack Developer · Computer Science student</div><div class="muted" style="font-size:12.5px">Porto, Portugal · alex.moreira@example.com · github.com/alexmoreira-demo</div>
<h2>Profile</h2><p>Curious and detail-oriented developer who enjoys turning messy problems into simple, reliable software. Experience across web, mobile and tooling, with a focus on clean architecture, testing and accessibility. (Fictional demo profile.)</p>
<h2>Experience</h2>
<div class="row"><span>Junior Full-Stack Developer — Lumen Labs</span><span class="muted">2025 – Present</span></div><ul><li>Built the analytics dashboard used by 300+ teams (React, TypeScript, PostgreSQL).</li><li>Cut average report load time from 4.2 s to 0.9 s with query tuning and caching.</li><li>Introduced end-to-end testing with Playwright, reducing regressions by 60%.</li></ul>
<div class="row"><span>Software Intern — Brightwave Studio</span><span class="muted">Summer 2024</span></div><ul><li>Developed a booking widget in Vue and a REST API in Node.js.</li><li>Paired with designers to improve mobile accessibility scores from 71 to 96.</li></ul>
<h2>Education</h2><div class="row"><span>BSc Computer Science — Northbridge Institute of Technology</span><span class="muted">2023 – 2026</span></div><p>Average grade 17/20. Teaching assistant for Algorithms &amp; Data Structures.</p>
<h2>Skills</h2><div class="tags">${["TypeScript", "React", "Node.js", "PostgreSQL", "Java", "Python", "Docker", "Git", "Playwright", "Figma"].map((s) => `<span>${s}</span>`).join("")}</div>
<h2>Highlights</h2><ul><li>1st place — Northbridge Hack Night 2025 (team of four).</li><li>Open-source contributor to two developer-tooling projects.</li><li>Speaker at the Porto Web Meetup (accessible forms).</li></ul>
</div></body></html>`;
const manualHtml = `<html><head><style>${css}</style></head><body>
<div class="page"><h1>Meridian Scheduler</h1><div class="sub">User manual · version 1.2 (fictional demo document)</div><h2>1. Getting started</h2><p>Sign in with your clinic account, choose your location and open <b>Schedule</b>. The week view shows every team member and shift at a glance.</p><h2>2. Creating shifts</h2><ul><li>Click an empty cell and pick a shift type.</li><li>Drag a shift to move it; hold Shift to duplicate.</li><li>Conflicts are highlighted in red and explained on hover.</li></ul></div>
<div class="page"><h2>3. Rules &amp; fairness</h2><p>Meridian checks rest periods, weekly hours and fair distribution of night shifts. You can adjust each rule in <b>Settings → Rules</b>.</p><h2>4. Reports</h2><p>Export monthly hours per person as CSV or PDF. Reports are generated in the background and listed under <b>Reports</b>.</p><h2>5. Support</h2><p>Questions? Contact support@example.com.</p></div>
</body></html>`;
const browserApp = await chromium.launch();
const page = await browserApp.newPage();
for (const [file, html] of [["cv.pdf", cvHtml], ["meridian-manual.pdf", manualHtml]]) {
  await page.setContent(html);
  writeFileSync(path.join(OUT, file), await page.pdf({ format: "A4", printBackground: true }));
}
await browserApp.close();
console.log("Ficheiros gerados em", OUT);
