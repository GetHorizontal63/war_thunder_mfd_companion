import { store, connect, army, vehicleName } from './store.js';
import { adjust, colorName, cycleColor, initTheme } from './theme.js';
import { initUnits, setUnits, units } from './units.js';
import { MapPage } from './pages/map.js';
import { FlightPage } from './pages/flight.js';
import { EnginePage } from './pages/engine.js';
import { LogPage } from './pages/log.js';
import { RawPage } from './pages/raw.js';

const PAGES = { map: MapPage, flt: FlightPage, eng: EnginePage, log: LogPage, raw: RawPage };
const DEFAULTS = ['auto', 'map', 'eng', 'log'];

// Page select sits on the top and bottom rows; the side buttons belong to the page on screen.
// null leaves a blank button, so the top row matches the five below.
const TOP_KEYS = ['auto', 'map', 'flt', 'eng', null];
// The last bottom buttons are display settings: each shows its current state and steps it on press.
const SETTING_KEYS = [
  { label: () => colorName().toUpperCase(), press: () => cycleColor(1) },
  { label: () => (units() === 'imperial' ? 'IMP' : 'MET'), press: () => setUnits(units() === 'imperial' ? 'metric' : 'imperial') },
  { label: () => 'FULL', press: toggleFullscreen },
];
const BOTTOM_KEYS = ['log', 'raw', ...SETTING_KEYS];
const KEYS = [...TOP_KEYS, ...BOTTOM_KEYS].filter(k => typeof k === 'string');
const SIDE_KEYS = 6;
const LEGEND_MS = 120;

const FULL_PAGES = ['flt'];
const ORIENTATIONS = ['h', 'v'];
const SHAPE_KEY = 'wtmfd.fullShape';
const FULL_CONTROLS_MS = 3000;

const panesRoot = document.getElementById('panes');
const panes = [];

// AUTO shows the flight instruments once you're flying, and the map until then.
const autoPage = () => (army() === 'air' ? 'flt' : 'map');

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function rocker(label, onUp, onDown) {
  const wrap = document.createElement('div');
  const body = document.createElement('div');
  body.className = 'rocker';
  const up = document.createElement('button');
  up.textContent = '▲';
  up.title = `${label} up`;
  up.onclick = onUp;
  const down = document.createElement('button');
  down.textContent = '▼';
  down.title = `${label} down`;
  down.onclick = onDown;
  const name = document.createElement('span');
  name.textContent = label;
  body.append(up, name, down);
  wrap.append(body);
  return wrap;
}

class Pane {
  constructor(cell, key) {
    this.key = key;
    this.shown = null;
    this.page = null;
    this.sideActions = { left: [], right: [] };
    this.lastLegends = '';
    this.nextLegends = 0;

    this.cell = cell;
    cell.className = 'cell';
    cell.innerHTML = `<div class="pane">
      <span class="lamp tl"></span><span class="lamp tr"></span>
      <div class="osb-row top"></div>
      <div class="osb-col left"></div>
      <div class="screen">
        <div class="pane-body"></div>
        <div class="legends">
          <div class="legend-row top"></div><div class="legend-row bottom"></div>
          <div class="legend-col left"></div><div class="legend-col right"></div>
        </div>
      </div>
      <div class="osb-col right"></div>
      <div class="osb-row bottom"></div>
    </div>`;
    this.root = cell.querySelector('.pane');
    this.body = cell.querySelector('.pane-body');

    this.pageLegends = [
      ...this.buildRow(cell, 'top', TOP_KEYS),
      ...this.buildRow(cell, 'bottom', BOTTOM_KEYS),
    ];
    this.sideLegends = { left: this.buildSide(cell, 'left'), right: this.buildSide(cell, 'right') };
    this.sync();
  }

  buildRow(cell, name, keys) {
    const row = cell.querySelector(`.osb-row.${name}`);
    const legends = cell.querySelector(`.legend-row.${name}`);
    return keys.map(entry => {
      const setting = entry && typeof entry === 'object' ? entry : null;
      const key = setting ? null : entry;
      const button = document.createElement('button');
      button.className = 'osb';
      if (!entry) {
        // Blank button: present on the bezel, does nothing.
      } else if (setting) {
        button.onclick = setting.press;
      } else {
        button.title = key.toUpperCase();
        button.onclick = () => {
          this.key = key;
          this.sync();
          saveLayout();
        };
      }
      row.append(button);
      const legend = document.createElement('span');
      legend.className = 'legend';
      const label = document.createElement('b');
      label.textContent = setting ? setting.label() : key?.toUpperCase() ?? '';
      legend.append(label);
      legends.append(legend);
      return { key, setting, legend, label };
    });
  }

  buildSide(cell, side) {
    const column = cell.querySelector(`.osb-col.${side}`);
    const legends = cell.querySelector(`.legend-col.${side}`);
    const spacer = () => legends.append(document.createElement('div'));

    column.append(side === 'left'
      ? rocker('GAIN', () => adjust('text', 1), () => adjust('text', -1))
      : rocker('SYM', () => cycleColor(1), () => cycleColor(-1)));
    spacer();

    const cells = [];
    for (let i = 0; i < SIDE_KEYS; i++) {
      const wrap = document.createElement('div');
      const button = document.createElement('button');
      button.className = 'osb';
      button.onclick = () => {
        this.sideActions[side][i]?.press();
        this.lastLegends = '';
      };
      wrap.append(button);
      column.append(wrap);

      const holder = document.createElement('div');
      const legend = document.createElement('span');
      legend.className = 'legend';
      holder.append(legend);
      legends.append(holder);
      cells.push(legend);
    }

    column.append(side === 'left'
      ? rocker('BRT', () => adjust('brightness', 1), () => adjust('brightness', -1))
      : rocker('CON', () => adjust('contrast', 1), () => adjust('contrast', -1)));
    spacer();
    return cells;
  }

  sync() {
    const target = this.key === 'auto' ? autoPage() : this.key;
    if (target !== this.shown) {
      this.page?.destroy?.();
      this.body.replaceChildren();
      this.page = new PAGES[target](this.body, {});
      this.shown = target;
      this.lastLegends = '';
    }
    for (const { key, legend } of this.pageLegends) {
      if (!key) continue;
      legend.classList.toggle('active', key === target || (this.key === 'auto' && key === 'auto'));
    }
  }

  sideKeys() {
    const keys = this.page?.osbs?.() ?? {};
    const left = [...(keys.left ?? [])];
    if (FULL_PAGES.includes(this.shown)) {
      left[SIDE_KEYS - 1] = { label: 'EXPAND', press: () => openFull(this.shown) };
    }
    return { left, right: keys.right ?? [] };
  }

  updateLegends(now) {
    if (now < this.nextLegends) return;
    this.nextLegends = now + LEGEND_MS;

    for (const { setting, label } of this.pageLegends) {
      if (setting) label.textContent = setting.label();
    }

    this.sideActions = this.sideKeys();
    const signature = JSON.stringify(this.sideActions);
    if (signature === this.lastLegends) return;
    this.lastLegends = signature;

    for (const side of ['left', 'right']) {
      this.sideLegends[side].forEach((legend, i) => {
        const key = this.sideActions[side][i];
        legend.replaceChildren();
        legend.classList.toggle('active', Boolean(key?.active));
        if (key) {
          const label = document.createElement('b');
          label.textContent = key.label;
          legend.append(label);
        }
      });
    }
  }

  render(dt, now) {
    this.page?.render?.(dt);
    this.updateLegends(now);
    const inVehicle = army() !== null;
    this.root.classList.toggle('linked', store.connected && inVehicle);
    this.root.classList.toggle('waiting', store.connected && !inVehicle);
  }
}

// Each entry is a page key for a new screen, or an existing Pane to carry over with its page as it is.
function buildPanes(entries, orientation = 'h') {
  const kept = new Set(entries.filter(e => e instanceof Pane));
  for (const pane of panes.splice(0)) {
    if (!kept.has(pane)) pane.page?.destroy?.();
  }
  panesRoot.replaceChildren();
  panesRoot.dataset.count = entries.length;
  panesRoot.dataset.orientation = orientation;
  for (const entry of entries) {
    if (entry instanceof Pane) {
      panesRoot.append(entry.cell);
      panes.push(entry);
      continue;
    }
    const cell = document.createElement('section');
    panesRoot.append(cell);
    panes.push(new Pane(cell, entry));
  }
  document.querySelectorAll('[data-panes]').forEach(b =>
    b.classList.toggle('active', Number(b.dataset.panes) === entries.length
      && (b.dataset.orientation ?? orientation) === orientation));
}

// Screens in reading order as they appear: top row first, then left to right.
function panesOnScreen() {
  const place = pane => pane.cell.getBoundingClientRect();
  return [...panes].sort((a, b) => {
    const ra = place(a);
    const rb = place(b);
    return Math.abs(ra.top - rb.top) > 4 ? ra.top - rb.top : ra.left - rb.left;
  });
}

// The layout lives in the URL so each monitor or tablet can bookmark its own, e.g. ?panes=map,auto
function saveLayout() {
  const url = new URL(location.href);
  url.searchParams.set('panes', panes.map(p => p.key).join(','));
  if (panes.length === 3) url.searchParams.set('layout', panesRoot.dataset.orientation);
  else url.searchParams.delete('layout');
  history.replaceState(null, '', url);
}

function loadLayout() {
  const params = new URLSearchParams(location.search);
  const keys = (params.get('panes') ?? '').split(',').filter(k => KEYS.includes(k));
  const orientation = ORIENTATIONS.find(o => o === params.get('layout')) ?? 'h';
  if ([1, 2, 3, 4].includes(keys.length)) return { keys, orientation };
  return { keys: DEFAULTS.slice(0, innerWidth > innerHeight * 1.2 ? 2 : 1), orientation };
}

document.querySelectorAll('[data-panes]').forEach(button => {
  button.onclick = () => {
    // Fewer screens keeps the top-left ones; more screens adds pages not already showing.
    const count = Number(button.dataset.panes);
    const entries = panesOnScreen().slice(0, count);
    const keys = entries.map(p => p.key);
    while (entries.length < count) {
      const key = DEFAULTS.find(k => !keys.includes(k)) ?? 'map';
      keys.push(key);
      entries.push(key);
    }
    buildPanes(entries, button.dataset.orientation);
    saveLayout();
  };
});

// Full-screen instruments: one page with no bezel, in a square or a circle.
const fullView = document.getElementById('full-view');
const fullStage = document.getElementById('full-stage');
let fullPage = null;
let fullKey = null;

function fullShape() {
  return localStorage.getItem(SHAPE_KEY) === 'circle' ? 'circle' : 'square';
}

function buildFull() {
  const shape = fullShape();
  fullPage?.destroy?.();
  fullStage.replaceChildren();
  fullStage.classList.toggle('circle', shape === 'circle');
  fullPage = new PAGES[fullKey](fullStage, { shape });
  document.querySelectorAll('[data-shape]').forEach(b =>
    b.classList.toggle('active', b.dataset.shape === shape));
}

function openFull(key) {
  fullKey = key;
  fullView.hidden = false;
  buildFull();
  document.documentElement.requestFullscreen?.().catch(() => {});
}

function closeFull() {
  if (fullView.hidden) return;
  fullPage?.destroy?.();
  fullPage = null;
  fullStage.replaceChildren();
  fullView.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen();
}

document.querySelectorAll('[data-shape]').forEach(button => {
  button.onclick = () => {
    localStorage.setItem(SHAPE_KEY, button.dataset.shape);
    buildFull();
  };
});
document.getElementById('full-exit').onclick = closeFull;

// The instrument fills the screen, so its controls appear only when reached for.
let hideControls = 0;
fullView.addEventListener('pointermove', showControls);
fullView.addEventListener('pointerdown', showControls);

function showControls() {
  fullView.classList.add('controls');
  clearTimeout(hideControls);
  hideControls = setTimeout(() => fullView.classList.remove('controls'), FULL_CONTROLS_MS);
}

// Leaving browser fullscreen (Esc) leaves the instrument view too.
let wasFullscreen = false;
document.addEventListener('fullscreenchange', () => {
  if (wasFullscreen && !document.fullscreenElement) closeFull();
  wasFullscreen = Boolean(document.fullscreenElement);
});

const link = document.getElementById('link');
const vehicle = document.getElementById('vehicle');

function onTelemetry() {
  const inVehicle = army() !== null;
  link.textContent = !store.connected ? 'NO GAME' : inVehicle ? 'LINKED' : 'IN GAME';
  link.className = !store.connected ? 'link-down' : inVehicle ? 'link-up' : 'link-idle';
  vehicle.textContent = vehicleName();
  for (const pane of panes) pane.sync();
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (fullPage) {
    fullPage.render?.(dt);
  } else {
    for (const pane of panes) pane.render(dt, now);
  }
  requestAnimationFrame(frame);
}

initTheme();
initUnits();
const { keys: startKeys, orientation: startOrientation } = loadLayout();
buildPanes(startKeys, startOrientation);
connect(onTelemetry);
requestAnimationFrame(frame);

// A dedicated instrument display can bookmark its view, e.g. ?full=flt&shape=circle
const startup = new URLSearchParams(location.search);
if (FULL_PAGES.includes(startup.get('full'))) {
  if (startup.get('shape')) localStorage.setItem(SHAPE_KEY, startup.get('shape'));
  openFull(startup.get('full'));
}
