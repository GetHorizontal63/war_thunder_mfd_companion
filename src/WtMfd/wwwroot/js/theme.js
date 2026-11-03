// Display colour and the bezel's rocker settings. Saved per device, since each screen may differ.
const COLORS = { green: [77, 255, 154], white: [236, 243, 239], blue: [109, 180, 255] };
const NAMES = Object.keys(COLORS);
const COLOR_KEY = 'wtmfd.color';
const SETTINGS_KEY = 'wtmfd.display';

const LIMITS = {
  brightness: [0.4, 1.4, 0.1],
  contrast: [0.6, 1.6, 0.1],
  text: [0.7, 1.5, 0.1],
};

let current = 'green';
let settings = { brightness: 1, contrast: 1, text: 1 };

const root = document.documentElement;

function apply() {
  root.dataset.color = current;
  root.style.setProperty('--brightness', settings.brightness);
  root.style.setProperty('--contrast', settings.contrast);
  root.style.setProperty('--text-scale', settings.text);
}

export const colorName = () => current;

// Colour for canvas drawing, which can't read CSS variables directly.
export const ink = (alpha = 1) => `rgba(${COLORS[current].join(',')},${alpha})`;

function setColor(name) {
  current = name;
  localStorage.setItem(COLOR_KEY, name);
  apply();
}

export function cycleColor(direction = 1) {
  const next = (NAMES.indexOf(current) + direction + NAMES.length) % NAMES.length;
  setColor(NAMES[next]);
}

export function adjust(name, direction) {
  const [low, high, step] = LIMITS[name];
  settings[name] = Math.round(Math.min(high, Math.max(low, settings[name] + step * direction)) * 10) / 10;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  apply();
}

export function initTheme() {
  const requested = new URLSearchParams(location.search).get('color');
  const stored = localStorage.getItem(COLOR_KEY);
  current = NAMES.find(n => n === requested) ?? NAMES.find(n => n === stored) ?? current;
  try {
    settings = { ...settings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
  } catch {
    // Keep the defaults if the saved value is unreadable.
  }
  apply();
}
