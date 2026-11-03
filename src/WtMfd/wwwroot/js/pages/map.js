import { store, mapInfo, mapObjects, player } from '../store.js';
import { ink } from '../theme.js';
import { distance, rings, scaleBars } from '../units.js';
import { clamp, fitCanvas, gridArea, gridRef, isNum, rangeBearing, worldSize } from '../util.js';
import { findOverlay, overlayMarkers, overlayRect } from '../overlays.js';
import { cycleStyle, drawPosture, postureStyle } from '../posture.js';

const MAX_ZOOM = 15;
const TRAIL_LIMIT = 900;
const CLICK_SLOP = 6;

const RANGE_RADIUS = 0.42; // outer ring, as a share of the screen's smaller side
const AIR_SPAWNS = ['respawn_base_fighter', 'respawn_base_bomber', 'respawn_base_ucav'];

const FONT = 'Consolas, monospace';

// Map settings outlive the page: switching pages, changing layout or reloading brings the map back as it was.
// The view and mark only come back on the same map; a new battle starts fitted.
const SAVE_KEY = 'wtmfd.map';
const SAVE_MS = 500;
const shared = { generation: null, trail: [] };

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
  } catch {
    return {};
  }
}

// Same blink curves as the game's own map page.
function blinkValue(period, seconds) {
  const t = seconds % period;
  return Math.exp(-Math.pow(5 * t - 2, 4));
}

function objectColor(item, seconds) {
  if (!item.blink || !item['color[]']) return item.color ?? '#fff';
  const v = blinkValue(item.blink === 2 ? 1.2 : 2.0, seconds);
  const [r, g, b] = item['color[]'];
  const mix = (from, to) => Math.floor(from + (to - from) * v);
  return `rgb(${mix(r, 255)},${mix(g, 255)},${mix(b, 0)})`;
}

export class MapPage {
  constructor(root) {
    root.innerHTML = '<canvas class="fill"></canvas><div class="map-readout" hidden></div>';
    this.canvas = root.querySelector('canvas');
    this.readout = root.querySelector('.map-readout');

    const saved = loadSaved();
    this.mode = saved.mode === 'range' ? 'range' : 'combat';
    this.ringIndex = Number.isInteger(saved.ringIndex) ? saved.ringIndex : null;

    this.image = new Image();
    this.imageGeneration = null;
    this.overlay = undefined; // undefined: not checked yet; null: no overlay for this map
    this.overlayOn = Boolean(saved.overlayOn);
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.follow = Boolean(saved.follow);
    this.fitPending = true;
    this.saved = saved;
    this.restoreCentre = null;
    this.lastSave = 0;
    this.lastSaved = '';
    this.trail = [];
    this.mark = null;
    this.size = 1;
    this.origin = { x: 0, y: 0 };
    this.view = { k: 1, x: 0, y: 0 };
    this.seconds = 0;
    this.pointers = new Map();

    this.canvas.addEventListener('wheel', e => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('pointerdown', e => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', e => this.onPointerMove(e));
    this.canvas.addEventListener('pointerup', e => this.onPointerUp(e));
    this.canvas.addEventListener('pointercancel', e => this.pointers.delete(e.pointerId));
  }

  osbs() {
    const left = [
      { label: 'CBT', active: this.mode === 'combat', press: () => { this.mode = 'combat'; } },
      { label: 'RNG', active: this.mode === 'range', press: () => { this.mode = 'range'; } },
    ];
    if (this.overlay) left.push({ label: 'NE MAP', active: this.overlayOn, press: () => { this.overlayOn = !this.overlayOn; } });
    if (this.showingOverlay()) left.push({ label: postureStyle(), press: cycleStyle });
    if (this.mode === 'range') {
      const { values, label } = rings();
      const selected = this.currentRing();
      return {
        left,
        right: values.map((value, index) => ({ value, index })).reverse().map(({ value, index }) => ({
          label: `${value}${label}`,
          active: index === selected,
          press: () => { this.ringIndex = index; },
        })),
      };
    }
    const centre = () => ({ x: this.canvas.clientWidth / 2, y: this.canvas.clientHeight / 2 });
    return {
      left,
      right: [
        { label: 'FOLLOW', active: this.follow, press: () => { this.follow = true; } },
        { label: 'FIXED', active: !this.follow, press: () => { this.follow = false; } },
        { label: 'ZOOM+', press: () => this.zoomAt(centre(), this.zoom * 1.5) },
        { label: 'ZOOM-', press: () => this.zoomAt(centre(), this.zoom / 1.5) },
        { label: 'FIT', press: () => { this.fitPending = true; } },
      ],
    };
  }

  // Widest ring until the player picks one.
  currentRing() {
    return this.ringIndex ?? rings().values.length - 1;
  }

  // Frames the battle area, which on ground maps is well under half of the image.
  fitToGrid(info) {
    const area = gridArea(info);
    this.follow = false;
    this.zoom = clamp(1 / Math.max(area.w, area.h), 1, MAX_ZOOM);
    this.pan.x = this.size * (0.5 - (area.x + area.w / 2) * this.zoom);
    this.pan.y = this.size * (0.5 - (area.y + area.h / 2) * this.zoom);
    this.clampPan();
  }

  zoomAt(point, zoom) {
    const next = clamp(zoom, 1, MAX_ZOOM);
    const k = next / this.zoom;
    this.pan.x = point.x - this.origin.x - (point.x - this.origin.x - this.pan.x) * k;
    this.pan.y = point.y - this.origin.y - (point.y - this.origin.y - this.pan.y) * k;
    this.zoom = next;
    this.clampPan();
  }

  clampPan() {
    if (this.follow) return;
    const extent = this.size * (this.zoom - 1);
    this.pan.x = clamp(this.pan.x, -extent, 0);
    this.pan.y = clamp(this.pan.y, -extent, 0);
  }

  onWheel(e) {
    e.preventDefault();
    if (this.mode === 'combat') this.zoomAt({ x: e.offsetX, y: e.offsetY }, this.zoom * Math.exp(-e.deltaY * 0.0015));
  }

  onPointerDown(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    this.dragDistance = 0;
    this.pinch = null;
  }

  onPointerMove(e) {
    const previous = this.pointers.get(e.pointerId);
    if (!previous) return;
    const current = { x: e.offsetX, y: e.offsetY };
    this.pointers.set(e.pointerId, current);
    if (this.mode !== 'combat') {
      this.dragDistance += Math.hypot(current.x - previous.x, current.y - previous.y);
      return;
    }

    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch) this.zoomAt({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, this.zoom * span / this.pinch);
      this.pinch = span;
      this.dragDistance = Infinity;
      return;
    }

    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    this.dragDistance += Math.hypot(dx, dy);
    if (this.dragDistance > CLICK_SLOP) {
      this.follow = false;
      this.pan.x += dx;
      this.pan.y += dy;
      this.clampPan();
    }
  }

  onPointerUp(e) {
    const point = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (point && this.dragDistance <= CLICK_SLOP) {
      this.mark = this.mark ? null : this.toMap(point);
    }
  }

  toScreen(x, y) {
    return { x: this.view.x + x * this.view.k, y: this.view.y + y * this.view.k };
  }

  toMap(point) {
    return { x: (point.x - this.view.x) / this.view.k, y: (point.y - this.view.y) / this.view.k };
  }

  syncImage(info) {
    const generation = info?.map_generation ?? null;
    if (generation === this.imageGeneration) return;
    this.imageGeneration = generation;
    this.overlay = undefined;
    if (generation !== null) this.image.src = `/api/map.img?gen=${generation}`;

    // Every map page shares one track, so it survives page and layout changes.
    if (shared.generation !== generation) {
      shared.generation = generation;
      shared.trail = [];
    }
    this.trail = shared.trail;

    const view = this.saved?.view;
    const sameMap = generation !== null && view?.generation === generation;
    this.fitPending = !sameMap;
    // Until the combat view has been drawn, keep saving the view we were given rather than an unplaced one.
    this.heldView = sameMap ? view : null;
    this.mark = sameMap && this.saved.mark ? { ...this.saved.mark } : null;
    if (sameMap) {
      this.zoom = clamp(view.zoom, 1, MAX_ZOOM);
      this.restoreCentre = { x: view.cx, y: view.cy };
    } else {
      this.follow = false;
    }
    this.saved = null;
  }

  save(now) {
    if (now - this.lastSave < SAVE_MS || this.imageGeneration === null) return;
    this.lastSave = now;
    const k = this.size * this.zoom;
    const state = {
      mode: this.mode,
      ringIndex: this.ringIndex,
      follow: this.follow,
      overlayOn: this.overlayOn,
      view: this.heldView ?? {
        generation: this.imageGeneration,
        zoom: this.zoom,
        cx: (this.size / 2 - this.pan.x) / k,
        cy: (this.size / 2 - this.pan.y) / k,
      },
      mark: this.mark,
    };
    const text = JSON.stringify(state);
    if (text === this.lastSaved) return;
    this.lastSaved = text;
    localStorage.setItem(SAVE_KEY, text);
  }

  syncOverlay(info) {
    if (this.overlay === undefined) this.overlay = findOverlay(this.image, info);
  }

  showingOverlay() {
    return Boolean(this.overlay && this.overlayOn);
  }

  drawOverlay(ctx, info, alpha) {
    if (!this.showingOverlay()) return;
    const rect = overlayRect(this.overlay, info);
    const tl = this.toScreen(rect.x, rect.y);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.overlay.image, tl.x, tl.y, rect.w * this.view.k, rect.h * this.view.k);
    ctx.globalAlpha = 1;
  }

  drawPostureMarkers(ctx, info) {
    if (!this.showingOverlay()) return;
    drawPosture(ctx, overlayMarkers(this.overlay, info, mapObjects()),(x, y) => this.toScreen(x, y), this.size / 70);
  }

  updateTrail(self) {
    if (!self) return;
    const last = this.trail.at(-1);
    if (last && last.x === self.x && last.y === self.y) return;
    // A large jump is a respawn, not movement.
    if (last && Math.hypot(last.x - self.x, last.y - self.y) > 0.15) this.trail.length = 0;
    this.trail.push({ x: self.x, y: self.y });
    if (this.trail.length > TRAIL_LIMIT) this.trail.shift();
  }

  render(dt) {
    this.seconds += dt;
    const { ctx, w, h } = fitCanvas(this.canvas);
    const info = mapInfo();
    const self = player();

    // A layout change resizes the screen: keep the same part of the map in view.
    const size = Math.max(1, Math.min(w, h));
    if (size !== this.size && this.size > 1) {
      const centre = { x: (this.size / 2 - this.pan.x) / this.size, y: (this.size / 2 - this.pan.y) / this.size };
      this.pan.x = size / 2 - centre.x * size;
      this.pan.y = size / 2 - centre.y * size;
    }
    this.size = size;
    this.origin = { x: (w - this.size) / 2, y: (h - this.size) / 2 };
    this.syncImage(info);
    this.updateTrail(self);

    ctx.fillStyle = '#010302';
    ctx.fillRect(0, 0, w, h);
    ctx.font = `700 ${Math.max(10, this.size / 46)}px ${FONT}`;

    if (!info) {
      ctx.fillStyle = ink(0.6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(store.connected ? 'NO MAP DATA' : 'NO GAME', w / 2, h / 2 - 10);
      ctx.fillText(store.connected ? 'THE MAP APPEARS ONCE YOU SPAWN' : 'WAITING FOR WAR THUNDER', w / 2, h / 2 + 10);
      this.readout.hidden = true;
      return;
    }
    this.syncOverlay(info);

    if (this.mode === 'range') this.renderRange(ctx, w, h, info, self);
    else this.renderCombat(ctx, w, h, info, self);
    this.updateReadout(info, self);
    this.save(performance.now());
  }

  renderCombat(ctx, w, h, info, self) {
    if (this.fitPending) {
      this.fitPending = false;
      this.fitToGrid(info);
    }
    if (this.restoreCentre) {
      this.pan.x = this.size / 2 - this.restoreCentre.x * this.size * this.zoom;
      this.pan.y = this.size / 2 - this.restoreCentre.y * this.size * this.zoom;
      this.restoreCentre = null;
      this.clampPan();
    }
    this.heldView = null;
    if (this.follow && self) {
      this.pan.x = this.size / 2 - self.x * this.size * this.zoom;
      this.pan.y = this.size / 2 - self.y * this.size * this.zoom;
    }
    this.view = {
      k: this.size * this.zoom,
      x: this.origin.x + this.pan.x,
      y: this.origin.y + this.pan.y,
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.origin.x, this.origin.y, this.size, this.size);
    ctx.clip();

    const tl = this.toScreen(0, 0);
    if (this.image.complete && this.image.naturalWidth) ctx.drawImage(this.image, tl.x, tl.y, this.view.k, this.view.k);
    this.drawOverlay(ctx, info, 0.85);

    this.drawGrid(ctx, info, tl, this.view.k);
    this.drawPostureMarkers(ctx, info);
    this.drawTrail(ctx);
    this.drawObjects(ctx, true);
    if (self) this.drawPlayer(ctx, self);
    this.drawMark(ctx, self);
    ctx.restore();

    this.drawScale(ctx, info, h);
  }

  // Distance view: you at the centre, rings in miles, north up.
  renderRange(ctx, w, h, info, self) {
    const cx = w / 2;
    const cy = h / 2;
    const outer = this.size * RANGE_RADIUS;
    const { values, metres } = rings();
    const range = values[this.currentRing()];
    const worldWidth = worldSize(info)[0];
    const k = outer * worldWidth / (range * metres);
    const centre = self ?? { x: 0.5, y: 0.5 };
    this.view = { k, x: cx - centre.x * k, y: cy - centre.y * k };

    if (this.image.complete && this.image.naturalWidth) {
      const tl = this.toScreen(0, 0);
      ctx.globalAlpha = 0.45;
      ctx.drawImage(this.image, tl.x, tl.y, k, k);
      ctx.globalAlpha = 1;
    }
    this.drawOverlay(ctx, info, 0.45);

    this.drawRings(ctx, cx, cy, outer, range);
    this.drawPostureMarkers(ctx, info);
    this.drawTrail(ctx);
    this.drawObjects(ctx, false);
    if (self) this.drawPlayer(ctx, self);
    this.drawMark(ctx, self);
  }

  drawRings(ctx, cx, cy, outer, range) {
    ctx.strokeStyle = ink(0.85);
    ctx.fillStyle = ink();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (const ring of rings().values.filter(v => v <= range)) {
      const radius = outer * ring / range;
      ctx.lineWidth = ring === range ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Labelled up and to the right, clear of the player and the compass marks.
      const x = cx + radius * Math.SQRT1_2;
      const y = cy - radius * Math.SQRT1_2;
      const label = String(ring);
      const width = ctx.measureText(label).width;
      ctx.save();
      ctx.fillStyle = '#010302';
      ctx.fillRect(x - 3, y - 9, width + 6, 18);
      ctx.restore();
      ctx.fillText(label, x, y);
    }

    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(0.35);
    ctx.beginPath();
    ctx.moveTo(cx - outer, cy);
    ctx.lineTo(cx + outer, cy);
    ctx.moveTo(cx, cy - outer);
    ctx.lineTo(cx, cy + outer);
    ctx.stroke();

    ctx.fillStyle = ink();
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - outer - 12);
  }

  drawGrid(ctx, info, tl, span) {
    const [wx, wy] = worldSize(info);
    const stepX = info.grid_steps[0] / wx * span;
    const stepY = info.grid_steps[1] / wy * span;
    const area = gridArea(info);
    const left = tl.x + area.x * span;
    const top = tl.y + area.y * span;
    const right = left + area.w * span;
    const bottom = top + area.h * span;

    // Shade everything outside the battle area.
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath();
    ctx.rect(tl.x, tl.y, span, span);
    ctx.rect(left, top, right - left, bottom - top);
    ctx.fill('evenodd');

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    for (let x = left; x <= right + 1; x += stepX) {
      ctx.moveTo(Math.floor(x) + .5, top);
      ctx.lineTo(Math.floor(x) + .5, bottom);
    }
    for (let y = top; y <= bottom + 1; y += stepY) {
      ctx.moveTo(left, Math.floor(y) + .5);
      ctx.lineTo(right, Math.floor(y) + .5);
    }
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    const label = (value, x, y) => {
      ctx.strokeText(value, x, y);
      ctx.fillText(value, x, y);
    };
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const labelX = Math.max(left, this.origin.x) + 54;
    for (let n = 0, y = top + stepY / 2; y < bottom && n < 26; y += stepY, n++) {
      label(String.fromCharCode(65 + n), labelX, y);
    }
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    const labelY = Math.max(top, this.origin.y) + 28;
    for (let n = 1, x = left + stepX / 2; x < right; x += stepX, n++) {
      label(String(n), x, labelY);
    }
  }

  drawTrail(ctx) {
    if (this.trail.length < 2) return;
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    this.trail.forEach((p, i) => {
      const s = this.toScreen(p.x, p.y);
      if (i) ctx.lineTo(s.x, s.y);
      else ctx.moveTo(s.x, s.y);
    });
    ctx.stroke();
  }

  drawObjects(ctx, includeSpawns) {
    // With the posture map on, spotted ground units and ground targets only clutter it.
    const hideGround = this.showingOverlay();
    for (const item of mapObjects()) {
      if (hideGround && (item.type === 'ground_model' || item.icon === 'bombing_point' || item.icon === 'defending_point')) continue;
      const spawn = String(item.icon).startsWith('respawn_base');
      // Only aircraft spawns are drawn; any other spawn points the game sends are skipped.
      if (spawn && (!includeSpawns || !AIR_SPAWNS.includes(item.icon))) continue;
      if (item.type === 'airfield') this.drawAirfield(ctx, item);
      else if (item.icon !== 'Player') this.drawObject(ctx, item);
    }
  }

  drawAirfield(ctx, item) {
    const a = this.toScreen(item.sx, item.sy);
    const b = this.toScreen(item.ex, item.ey);
    ctx.strokeStyle = objectColor(item, this.seconds);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawObject(ctx, item) {
    if (!isNum(item.x) || !isNum(item.y)) return;
    const { x, y } = this.toScreen(item.x, item.y);
    const color = objectColor(item, this.seconds);
    const icon = String(item.icon ?? item.type ?? '?');

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;

    if (icon === 'capture_zone') {
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      if (item.zone_label) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(item.zone_label, 0, 1);
        ctx.fillText(item.zone_label, 0, 1);
      }
    } else if (AIR_SPAWNS.includes(icon)) {
      ctx.beginPath();
      ctx.rect(-7, -7, 14, 14);
      ctx.fill();
      ctx.stroke();
    } else if (icon === 'bombing_point' || icon === 'defending_point') {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.rect(-7, -7, 14, 14);
      ctx.fill();
      ctx.stroke();
    } else if (item.type === 'aircraft' && isNum(item.dx)) {
      ctx.rotate(Math.atan2(item.dx, -item.dy));
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon[0], 0, 1);
    }
    ctx.restore();
  }

  drawPlayer(ctx, self) {
    const { x, y } = this.toScreen(self.x, self.y);
    const dx = isNum(self.dx) ? self.dx : 0;
    const dy = isNum(self.dy) ? self.dy : -1;
    const w = 8;
    const l = 26;
    const bx = x - l / 2 * dx;
    const by = y - l / 2 * dy;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - w * dy, by + w * dx);
    ctx.lineTo(bx + w * dy, by - w * dx);
    ctx.lineTo(bx + l * dx, by + l * dy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  drawMark(ctx, self) {
    if (!this.mark) return;
    const m = this.toScreen(this.mark.x, this.mark.y);
    ctx.strokeStyle = '#ffc23d';
    ctx.lineWidth = 2;
    if (self) {
      const s = this.toScreen(self.x, self.y);
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(m.x - 9, m.y);
    ctx.lineTo(m.x + 9, m.y);
    ctx.moveTo(m.x, m.y - 9);
    ctx.lineTo(m.x, m.y + 9);
    ctx.stroke();
  }

  drawScale(ctx, info, h) {
    const metresPerPixel = worldSize(info)[0] / this.view.k;
    const bars = scaleBars();
    const metres = bars.find(n => n / metresPerPixel >= 70) ?? bars.at(-1);
    const pixels = metres / metresPerPixel;
    const x = this.origin.x + this.size - pixels - 62;
    const y = Math.min(h, this.origin.y + this.size) - 34;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + pixels, y);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = distance(metres);
    ctx.strokeText(label, x + pixels / 2, y - 3);
    ctx.fillText(label, x + pixels / 2, y - 3);
  }


  updateReadout(info, self) {
    const parts = [];
    if (self) parts.push(`POS ${gridRef(info, self)}`);
    if (this.mode === 'range') parts.push(`RNG ${rings().values[this.currentRing()]} ${rings().label}`);
    if (this.mark) {
      parts.push(`MARK ${gridRef(info, this.mark)}`);
      if (self) {
        const { range, bearing } = rangeBearing(info, self, this.mark);
        parts.push(`${distance(range)} / ${String(Math.round(bearing) % 360).padStart(3, '0')}°`);
      }
    }
    this.readout.textContent = parts.join('  ');
    this.readout.hidden = parts.length === 0;
  }
}
