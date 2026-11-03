// The game reports metric. Everything shown passes through here, so one toggle changes the lot.
const STORAGE_KEY = 'wtmfd.units';

const METRES_PER_FOOT = 0.3048;
const METRES_PER_MILE = 1609.344;
const KMH_PER_KNOT = 1.852;
const LB_PER_KG = 2.20462;
const FEET_PER_MINUTE_PER_MS = 196.85;
const SHORT_RANGE_FEET = 5000;

// The rings stay round numbers in either system.
const RINGS = {
  imperial: { values: [3, 5, 10, 20], metres: METRES_PER_MILE, label: 'MI' },
  metric: { values: [5, 10, 20, 30], metres: 1000, label: 'KM' },
};

// Bar lengths for the map scale, in metres.
const SCALE_BARS = {
  imperial: [500, 1000, 2500].map(f => f * METRES_PER_FOOT)
    .concat([1, 2, 5, 10, 20, 50].map(m => m * METRES_PER_MILE)),
  metric: [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000],
};

let system = 'imperial';

export const units = () => system;
const imperial = () => system === 'imperial';

export function setUnits(next) {
  if (next !== 'imperial' && next !== 'metric') return;
  system = next;
  localStorage.setItem(STORAGE_KEY, next);
}

export function initUnits() {
  const requested = new URLSearchParams(location.search).get('units');
  setUnits(requested ?? localStorage.getItem(STORAGE_KEY) ?? system);
}

const scaled = (value, factor) => (typeof value === 'number' ? value * factor : value);

export const airspeed = kmh => scaled(kmh, imperial() ? 1 / KMH_PER_KNOT : 1);
export const airspeedUnit = () => (imperial() ? 'KT' : 'KM/H');
export const altitude = metres => scaled(metres, imperial() ? 1 / METRES_PER_FOOT : 1);
export const altitudeUnit = () => (imperial() ? 'FT' : 'M');
export const climb = ms => scaled(ms, imperial() ? FEET_PER_MINUTE_PER_MS : 1);
export const climbUnit = () => (imperial() ? 'FPM' : 'M/S');
export const mass = kg => scaled(kg, imperial() ? LB_PER_KG : 1);
export const massUnit = () => (imperial() ? 'lb' : 'kg');
export const temperature = c => (typeof c === 'number' && imperial() ? c * 9 / 5 + 32 : c);
export const temperatureUnit = () => (imperial() ? '°F' : '°C');

// Altitude tape spacing in the units shown.
export const altitudeTape = () => (imperial() ? { step: 500, pixels: 0.11 } : { step: 200, pixels: 0.35 });

export function distance(metres) {
  if (imperial()) {
    const feet = metres / METRES_PER_FOOT;
    if (feet < SHORT_RANGE_FEET) return `${Math.round(feet / 10) * 10} ft`;
    return `${(metres / METRES_PER_MILE).toFixed(1)} mi`;
  }
  return metres >= 10000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
}

export const rings = () => RINGS[system];
export const scaleBars = () => SCALE_BARS[system];
