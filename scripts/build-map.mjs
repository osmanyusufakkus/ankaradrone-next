// Proje haritasının zeminini (public/images/ankara-harita.svg) üretir.
//
//   node scripts/build-map.mjs
//
// Ana yollar, ilçe sınırları ve göller OpenStreetMap'ten (Overpass API) bir kez
// çekilip sitenin renkleriyle tek bir SVG'ye çizilir. Ziyaretçinin tarayıcısı
// hiçbir harita servisine bağlanmaz. Yalnızca haritanın kapsadığı alanı
// (lib/map-bounds.json) değiştirirseniz yeniden çalıştırmanız gerekir; yeni
// semt eklemek için lib/map.ts yeterli.
//
// OpenStreetMap verisi kaynak gösterme şartıyla kullanılır: haritanın altındaki
// "© OpenStreetMap katkıcıları" yazısını kaldırmayın.

import { readFile, writeFile } from "node:fs/promises";

const ENDPOINT = "https://overpass-api.de/api/interpreter";
const OUT = new URL("../public/images/ankara-harita.svg", import.meta.url);
const bounds = JSON.parse(await readFile(new URL("../lib/map-bounds.json", import.meta.url), "utf8"));

const WIDTH = 1000;
const midLat = ((bounds.south + bounds.north) / 2) * (Math.PI / 180);
const scale = WIDTH / (bounds.east - bounds.west);
const scaleY = scale / Math.cos(midLat);
const HEIGHT = Math.round((bounds.north - bounds.south) * scaleY);

const project = ({ lat, lon }) => [(lon - bounds.west) * scale, (bounds.north - lat) * scaleY];

const pad = 0.03;
const bbox = [bounds.south - pad, bounds.west - pad, bounds.north + pad, bounds.east + pad].join(",");

async function overpass(body) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": "static-map-builder/1.0",
      },
      body: `data=${encodeURIComponent(`[out:json][timeout:50];${body}out geom;`)}`,
    });
    if (res.ok) return (await res.json()).elements;
    if (attempt === 4) throw new Error(`Overpass ${res.status} döndürdü, biraz sonra tekrar deneyin.`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 6000)); // 429: sıra bekle
  }
}

/** Douglas–Peucker: gözle fark edilmeyen noktaları atar. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points.at(-1);
  const length = Math.hypot(bx - ax, by - ay);
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const distance = length
      ? Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / length
      : Math.hypot(px - ax, py - ay);
    if (distance > worst) [worst, index] = [distance, i];
  }
  if (worst <= tolerance) return [points[0], points.at(-1)];
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ];
}

/** Uç uca gelen parçaları birleştirir; yoksa her kısa parça ayrı çizgi olur. */
function join(lines) {
  const key = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const byStart = new Map();
  lines.forEach((line) => byStart.set(key(line[0]), [...(byStart.get(key(line[0])) ?? []), line]));
  const used = new Set();
  const out = [];
  for (const line of lines) {
    if (used.has(line)) continue;
    used.add(line);
    const merged = [...line];
    for (;;) {
      const next = (byStart.get(key(merged.at(-1))) ?? []).find((l) => !used.has(l));
      if (!next) break;
      used.add(next);
      merged.push(...next.slice(1));
    }
    out.push(merged);
  }
  return out;
}

const inView = (points) =>
  points.some(([x, y]) => x > -20 && x < WIDTH + 20 && y > -20 && y < HEIGHT + 20);

function toPath(lines, tolerance, close = false) {
  return join(lines)
    .filter(inView)
    .map((line) => simplify(line, tolerance))
    .map((line) => `M${line.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join("L")}${close ? "Z" : ""}`)
    .join("");
}

const geometry = (way) => way.geometry.map(project);
const members = (relation) =>
  relation.members.filter((m) => m.type === "way" && m.geometry && m.role !== "inner").map(geometry);

// Overpass aynı anda az istek kabul ediyor; sırayla.
const roads = await overpass(`way["highway"~"^(motorway|trunk|primary)$"](${bbox});`);
const districts = await overpass(`relation["boundary"="administrative"]["admin_level"="6"](${bbox});`);
const lakes = await overpass(
  `(way["natural"="water"]["name"~"Gölü|Barajı"](${bbox});relation["natural"="water"]["name"~"Gölü|Barajı"](${bbox}););`,
);

const major = roads.filter((r) => r.tags.highway !== "primary").map(geometry);
const minor = roads.filter((r) => r.tags.highway === "primary").map(geometry);
// Komşu iki ilçe aynı sınır parçasını paylaşır; bir kez çiz.
const borders = [
  ...new Map(
    districts.flatMap((d) =>
      d.members.filter((m) => m.type === "way" && m.geometry).map((m) => [m.ref, geometry(m)]),
    ),
  ).values(),
];
const water = lakes.flatMap((l) => (l.type === "way" ? [geometry(l)] : join(members(l))));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="none" stroke-linecap="round" stroke-linejoin="round">
<!-- © OpenStreetMap katkıcıları (ODbL) — scripts/build-map.mjs üretir -->
<path d="${toPath(water, 1.2, true)}" fill="#12406b"/>
<path d="${toPath(borders, 2)}" stroke="#7f9bb8" stroke-opacity=".22" stroke-width="1.5" stroke-dasharray="3 7"/>
<path d="${toPath(minor, 1.5)}" stroke="#28405c" stroke-width="2"/>
<path d="${toPath(major, 1.5)}" stroke="#3d6591" stroke-width="3"/>
</svg>
`;
await writeFile(OUT, svg);
console.log(`ankara-harita.svg: ${WIDTH}x${HEIGHT}, ${Math.round(svg.length / 1024)} KB`);
