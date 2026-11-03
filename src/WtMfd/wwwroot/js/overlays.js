// Nuclear Escalation infrastructure maps, pinned to the game's grid.
// x0/y0 is where the image's grid line 0 (left of column 1, top of row A) falls, in image pixels; step is one grid cell.
// The game's API names neither the map nor the mode, so a map is recognised by where its water and land fall.
import { gridArea, worldSize } from './util.js';

const OVERLAYS = [
  { id: 'archipelago', label: 'ARCHIPELAGO', x0: -250.9, y0: -283.9, stepX: 268, stepY: 268 },
  { id: 'south_eastern_city', label: 'SOUTHEASTERN CITY', x0: 94, y0: 96, stepX: 237, stepY: 237 },
];

const SAMPLE = 48;
const MATCH = 0.5;

// Each map comes as a picture with its markers cut out, plus the markers (and the front line, where the map has one)
// as grid positions: column/row, 0 = left/top grid line.
for (const overlay of OVERLAYS) {
  overlay.image = new Image();
  overlay.image.src = `/overlays/${overlay.id}.webp`;
  overlay.markers = [];
  overlay.front = [];
  fetch(`/overlays/${overlay.id}.json`).then(r => r.json()).then(data => {
    overlay.markers = data.markers ?? [];
    overlay.front = data.front ?? [];
  }).catch(() => {});
}

function toMap(info) {
  const area = gridArea(info);
  const [wx, wy] = worldSize(info);
  const cellW = info.grid_steps[0] / wx;
  const cellH = info.grid_steps[1] / wy;
  return (col, row) => ({ x: area.x + col * cellW, y: area.y + row * cellH });
}

// The game colours its own airfields and spawn points by team: red for the enemy, green or blue for us.
function teamAnchors(objects) {
  const anchors = [];
  for (const item of objects) {
    const rgb = item['color[]'];
    if (!rgb) continue;
    const isAirfield = item.type === 'airfield' && isFinite(item.sx);
    if (!isAirfield && !String(item.type).startsWith('respawn_base')) continue;
    anchors.push({
      x: isAirfield ? (item.sx + item.ex) / 2 : item.x,
      y: isAirfield ? (item.sy + item.ey) / 2 : item.y,
      own: !(rgb[0] > 150 && rgb[0] > rgb[1] * 2),
    });
  }
  return anchors.filter(a => isFinite(a.x) && isFinite(a.y));
}

// Which side of the front line a point is on: -1 west, 1 east.
function sideOfFront(front, point) {
  const row = front.reduce((best, p) => (Math.abs(p.y - point.y) < Math.abs(best.y - point.y) ? p : best));
  return Math.sign(point.x - row.x) || 1;
}

// Markers in the same 0–1 coordinates as map objects, each marked own: true/false, or null when the side can't be told.
export function overlayMarkers(overlay, info, objects) {
  const place = toMap(info);
  const markers = overlay.markers.map(m => ({ type: m.type, ...place(m.col, m.row), own: null }));
  const anchors = teamAnchors(objects);
  if (!anchors.length) return markers;

  const front = overlay.front.map(([col, row]) => place(col, row));
  if (front.length) {
    // Our half is the one most of our airfields and spawns are on.
    const vote = anchors.reduce((sum, a) => sum + (a.own ? 1 : -1) * sideOfFront(front, a), 0);
    if (vote) {
      for (const m of markers) m.own = sideOfFront(front, m) === Math.sign(vote);
      return markers;
    }
  }
  // No front line: each site belongs to the side of the nearest team-coloured airfield or spawn.
  for (const m of markers) {
    const nearest = anchors.reduce((best, a) => (Math.hypot(a.x - m.x, a.y - m.y) < Math.hypot(best.x - m.x, best.y - m.y) ? a : best));
    m.own = nearest.own;
  }
  return markers;
}

const ready = image => image.complete && image.naturalWidth > 0;

// Where the overlay sits on the game's map image, in the same 0–1 coordinates as map objects.
export function overlayRect(overlay, info) {
  const area = gridArea(info);
  const [wx, wy] = worldSize(info);
  const cellW = info.grid_steps[0] / wx;
  const cellH = info.grid_steps[1] / wy;
  const { naturalWidth: w, naturalHeight: h } = overlay.image;
  return {
    x: area.x - overlay.x0 / overlay.stepX * cellW,
    y: area.y - overlay.y0 / overlay.stepY * cellH,
    w: w / overlay.stepX * cellW,
    h: h / overlay.stepY * cellH,
  };
}

function pixels(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  draw(ctx);
  return ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
}

// How much bluer than red and green each pixel is: water stands out on both maps.
function correlation(a, b) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 255 || b[i + 3] < 255) continue;
    xs.push(a[i + 2] - (a[i] + a[i + 1]) / 2);
    ys.push(b[i + 2] - (b[i] + b[i + 1]) / 2);
  }
  if (xs.length < SAMPLE * SAMPLE / 4) return 0;
  const mean = v => v.reduce((s, n) => s + n, 0) / v.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

function score(overlay, mapImage, info) {
  const rect = overlayRect(overlay, info);
  const ours = pixels(ctx => ctx.drawImage(overlay.image, 0, 0, SAMPLE, SAMPLE));
  // Scale the whole game map so the overlay's footprint fills the sample; anything off the map stays transparent.
  const game = pixels(ctx => ctx.drawImage(mapImage, -rect.x / rect.w * SAMPLE, -rect.y / rect.h * SAMPLE, SAMPLE / rect.w, SAMPLE / rect.h));
  return correlation(ours, game);
}

// The overlay that matches the live map, or null. Returns undefined while images are still loading.
export function findOverlay(mapImage, info) {
  if (!ready(mapImage) || !info?.grid_steps || OVERLAYS.some(o => !ready(o.image))) return undefined;
  let best = null;
  for (const overlay of OVERLAYS) {
    const value = score(overlay, mapImage, info);
    console.debug(`map overlay ${overlay.id}: ${value.toFixed(2)}`);
    if (value >= MATCH && (!best || value > best.value)) best = { overlay, value };
  }
  return best?.overlay ?? null;
}
