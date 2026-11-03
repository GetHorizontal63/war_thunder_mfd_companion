export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const isNum = v => typeof v === 'number' && Number.isFinite(v);

export function fmt(v, digits = 0) {
  return isNum(v) ? v.toFixed(digits) : '---';
}

export function esc(text) {
  return String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}

export function placeholder(text) {
  return `<div class="placeholder">${esc(text)}</div>`;
}

export function tile(label, value, unit = '', cls = '') {
  const suffix = unit ? `<span class="unit">${esc(unit)}</span>` : '';
  return `<div class="tile ${cls}"><div class="label">${esc(label)}</div><div class="value">${esc(value)}${suffix}</div></div>`;
}

// Eases displayed values between telemetry frames, so 10 Hz data draws smoothly at screen rate.
export function ease(current, target, dt, rate = 12) {
  if (!isNum(target)) return target;
  if (!isNum(current)) return target;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function easeAngle(current, target, dt, rate = 12) {
  if (!isNum(target)) return target;
  if (!isNum(current)) return target;
  const delta = ((target - current + 540) % 360) - 180;
  return (current + delta * (1 - Math.exp(-rate * dt)) + 360) % 360;
}

// Sizes a canvas to its element in device pixels. Returns CSS-pixel dimensions.
export function fitCanvas(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, w, h };
}

// Rate-limits DOM rebuilds on pages that don't need to run at screen rate.
export function throttle(ms) {
  let last = 0;
  return () => {
    const now = performance.now();
    if (now - last < ms) return false;
    last = now;
    return true;
  };
}

// World-space helpers. Positions are normalised 0..1 across the map, as map_obj.json sends them.
export function worldSize(info) {
  return [info.map_max[0] - info.map_min[0], info.map_max[1] - info.map_min[1]];
}

export function rangeBearing(info, from, to) {
  const [wx, wy] = worldSize(info);
  const dx = (to.x - from.x) * wx;
  const dy = (to.y - from.y) * wy;
  return { range: Math.hypot(dx, dy), bearing: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360 };
}

export function headingOf(item) {
  if (!isNum(item?.dx) || !isNum(item?.dy)) return null;
  return (Math.atan2(item.dx, -item.dy) * 180 / Math.PI + 360) % 360;
}

// The lettered grid covers the battle area, not the whole map image. grid_zero is its top-left
// corner in world metres, with world Y pointing up the image.
export function gridArea(info) {
  if (!info.grid_zero || !info.grid_size) return { x: 0, y: 0, w: 1, h: 1 };
  const [wx, wy] = worldSize(info);
  return {
    x: (info.grid_zero[0] - info.map_min[0]) / wx,
    y: (info.map_max[1] - info.grid_zero[1]) / wy,
    w: info.grid_size[0] / wx,
    h: info.grid_size[1] / wy,
  };
}

export function gridRef(info, point) {
  const [wx, wy] = worldSize(info);
  const area = gridArea(info);
  const col = Math.floor((point.x - area.x) * wx / info.grid_steps[0]);
  const row = Math.floor((point.y - area.y) * wy / info.grid_steps[1]);
  const inside = point.x >= area.x && point.x <= area.x + area.w && point.y >= area.y && point.y <= area.y + area.h;
  return inside ? `${String.fromCharCode(65 + clamp(row, 0, 25))}${col + 1}` : '--';
}

