import { flightState, indicators } from '../store.js';
import { mass, massUnit, temperature, temperatureUnit } from '../units.js';
import { esc, fmt, isNum, placeholder, throttle, tile } from '../util.js';

// Columns appear only when some engine reports a non-zero value, so a jet shows no manifold pressure.
const COLUMNS = [
  [() => 'THR %', n => `throttle ${n}, %`, 0],
  [() => 'RPM', n => `RPM ${n}`, 0],
  [() => 'POWER hp', n => `power ${n}, hp`, 0],
  [() => `THRUST ${massUnit()}`, n => `thrust ${n}, kgs`, 0, mass],
  [() => 'MANIF atm', n => `manifold pressure ${n}, atm`, 2],
  [() => `OIL ${temperatureUnit()}`, n => `oil temp ${n}, C`, 0, temperature],
  [() => `WATER ${temperatureUnit()}`, n => `water temp ${n}, C`, 0, temperature],
  [() => 'PROP %', n => `efficiency ${n}, %`, 0],
];

function engineNumbers(state) {
  return Object.keys(state)
    .map(key => /^throttle (\d+), %$/.exec(key)?.[1])
    .filter(Boolean);
}

export class EnginePage {
  constructor(root) {
    root.innerHTML = '<div class="scroll"></div>';
    this.body = root.querySelector('.scroll');
    this.due = throttle(250);
  }

  render() {
    if (!this.due()) return;
    const state = flightState();
    if (!state) {
      this.body.innerHTML = placeholder('NO ENGINE DATA');
      return;
    }
    this.body.innerHTML = this.fuel(state) + this.surfaces(state) + this.engines(state);
  }

  fuel(state) {
    const fuel = state['Mfuel, kg'];
    const capacity = state['Mfuel0, kg'];
    if (!isNum(fuel) || !(capacity > 0)) return '';
    const share = fuel / capacity;
    const level = share < 0.15 ? 'bad' : share < 0.3 ? 'warn' : '';
    return `<div class="section"><h2>FUEL</h2>
      <div class="tile ${level}">
        <div class="value">${fmt(mass(fuel))}<span class="unit">/ ${fmt(mass(capacity))} ${massUnit()}</span></div>
        <div class="bar ${level}"><div style="width:${Math.min(100, share * 100)}%"></div></div>
      </div></div>`;
  }

  surfaces(state) {
    const ind = indicators() ?? {};
    const pct = key => (isNum(state[key]) ? fmt(state[key]) : '---');
    return `<div class="section"><h2>CONTROLS</h2><div class="tiles">
      ${tile('AILERON', pct('aileron, %'), '%')}
      ${tile('ELEVATOR', pct('elevator, %'), '%')}
      ${tile('RUDDER', pct('rudder, %'), '%')}
      ${tile('ROLL RATE', fmt(state['Wx, deg/s']), '°/s')}
      ${isNum(ind.clock_hour) ? tile('COCKPIT CLOCK', `${Math.floor(ind.clock_hour)}:${String(Math.floor(ind.clock_min)).padStart(2, '0')}`) : ''}
    </div></div>`;
  }

  engines(state) {
    const engines = engineNumbers(state);
    if (!engines.length) return '';
    const columns = COLUMNS.filter(([, key]) => engines.some(n => state[key(n)]));
    const head = columns.map(([label]) => `<th>${esc(label())}</th>`).join('');
    const rows = engines.map(n =>
      `<tr><td>ENG ${esc(n)}</td>${columns.map(([, key, digits, convert = v => v]) => `<td>${fmt(convert(state[key(n)]), digits)}</td>`).join('')}</tr>`);
    return `<div class="section"><h2>ENGINES</h2>
      <table class="data"><tr><th></th>${head}</tr>${rows.join('')}</table></div>`;
  }
}
