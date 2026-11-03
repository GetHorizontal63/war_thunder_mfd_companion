import { flightState, indicators } from '../store.js';
import { ink } from '../theme.js';
import { airspeed, airspeedUnit, altitude, altitudeTape, altitudeUnit, climb, climbUnit } from '../units.js';
import { clamp, ease, easeAngle, fitCanvas, fmt, isNum } from '../util.js';

// The game reports the horizon gauge's deflection, not attitude: aviahorizon_roll is negative in a
// right bank and aviahorizon_pitch is negative in a climb. Measured against heading rate and Vy.
const ROLL_SIGN = -1;
const PITCH_SIGN = -1;

const AMBER = '#ffc23d';
const RED = '#ff5148';
const SCREEN = '#010302';
const PANEL = 'rgba(1,3,2,.72)';

const SKY = '#2878c8';
const GROUND = '#7a4a1e';
const HORIZON_KEY = 'wtmfd.horizon';
const SHAPE_KEY = 'wtmfd.fullShape';

const CIRCLE_DIAMETER = 0.9; // share of the screen's width
// Room left for the on-screen button legends, as a share of the screen.
const LEGEND_WIDTH = 0.1;
const LEGEND_HEIGHT = 0.055;

const LOW_FUEL = 0.15;
const FONT = 'Consolas, monospace';
const BASE_SIZE = 620; // sizes below are designed for a screen this wide

export class FlightPage {
  constructor(root, { shape = null } = {}) {
    root.innerHTML = '<canvas class="fill"></canvas>';
    this.canvas = root.querySelector('canvas');
    this.fullView = shape !== null;
    this.shape = shape ?? (localStorage.getItem(SHAPE_KEY) === 'circle' ? 'circle' : 'square');
    this.shown = {};
    this.blueBrown = localStorage.getItem(HORIZON_KEY) === 'blueBrown';
  }

  osbs() {
    const shapeKey = (label, shape) => ({
      label,
      active: this.shape === shape,
      press: () => {
        this.shape = shape;
        localStorage.setItem(SHAPE_KEY, shape);
      },
    });
    return {
      left: [
        shapeKey('SQUARE', 'square'),
        shapeKey('CIRCLE', 'circle'),
        {
          label: 'BL/BR',
          active: this.blueBrown,
          press: () => {
            this.blueBrown = !this.blueBrown;
            localStorage.setItem(HORIZON_KEY, this.blueBrown ? 'blueBrown' : 'mono');
          },
        },
      ],
    };
  }

  smoothed(dt) {
    const state = flightState() ?? {};
    const ind = indicators() ?? {};
    const s = this.shown;
    s.ias = ease(s.ias, state['IAS, km/h'], dt);
    s.alt = ease(s.alt, state['H, m'], dt);
    s.vs = ease(s.vs, state['Vy, m/s'], dt, 6);
    s.pitch = ease(s.pitch, ind.aviahorizon_pitch, dt);
    s.roll = ease(s.roll, ind.aviahorizon_roll, dt);
    s.heading = easeAngle(s.heading, ind.compass, dt);
    return { state, ind, s };
  }

  render(dt) {
    const { ctx, w, h } = fitCanvas(this.canvas);
    const { state, ind, s } = this.smoothed(dt);
    const k = clamp(Math.min(w, h) / BASE_SIZE, 0.5, 2.5);

    ctx.fillStyle = SCREEN;
    ctx.fillRect(0, 0, w, h);

    if (!indicators() && !flightState()) {
      text(ctx, 'NO AIRCRAFT DATA', w / 2, h / 2, ink(0.6), 18 * k, 'center');
      return;
    }

    if (this.shape === 'circle') this.drawRound(ctx, w, h, k, state, ind, s);
    else this.drawSquare(ctx, w, h, k, state, ind, s);
  }

  drawSquare(ctx, w, h, k, state, ind, s) {
    // The horizon fills the whole screen; the instruments sit clear of the button legends.
    const marginX = this.fullView ? 0 : w * LEGEND_WIDTH;
    const marginY = this.fullView ? 0 : h * LEGEND_HEIGHT;
    const innerWidth = w - marginX * 2;
    const stripHeight = 74 * k;
    const tapeWidth = clamp(w * 0.14, 60 * k, 104 * k);
    const headingHeight = 38 * k;
    const tapeTop = marginY + headingHeight;
    const tapeHeight = h - marginY * 2 - headingHeight - stripHeight;

    drawAttitude(ctx, { x: 0, y: 0, w, h }, s.pitch, s.roll, k, Math.min(w, h) * 0.36, this.blueBrown);

    ctx.fillStyle = PANEL;
    ctx.fillRect(marginX, marginY, innerWidth, headingHeight);
    ctx.fillRect(marginX, h - marginY - stripHeight, innerWidth, stripHeight);
    ctx.save();
    ctx.translate(marginX, marginY);
    drawHeading(ctx, { x: 0, y: 0, w: innerWidth, h: headingHeight }, s.heading, k);
    ctx.restore();
    drawSpeedTape(ctx, { x: marginX, y: tapeTop, w: tapeWidth, h: tapeHeight }, s.ias, k);
    drawAltitudeTape(ctx, { x: w - marginX - tapeWidth, y: tapeTop, w: tapeWidth, h: tapeHeight }, s.alt, k);
    drawStrip(ctx, { x: marginX, y: h - marginY - stripHeight, w: innerWidth, h: stripHeight }, cells(state, ind, s), k);
  }

  // Everything has to sit inside the circle, so tapes shorten and the numbers move inward.
  drawRound(ctx, w, h, k, state, ind, s) {
    const radius = Math.min(w, h) * CIRCLE_DIAMETER / 2;
    const cx = w / 2;
    const cy = h / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    drawAttitude(ctx, { x: cx - radius, y: cy - radius, w: radius * 2, h: radius * 2 }, s.pitch, s.roll, k, radius * 0.8, this.blueBrown);
    ctx.restore();

    ctx.strokeStyle = ink();
    ctx.lineWidth = 2.5 * k;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    const tapeWidth = radius * 0.24;
    const tapeHeight = radius * 0.98;
    const inset = radius * 0.74;
    drawSpeedTape(ctx, { x: cx - inset - tapeWidth / 2, y: cy - tapeHeight / 2, w: tapeWidth, h: tapeHeight }, s.ias, k);
    drawAltitudeTape(ctx, { x: cx + inset - tapeWidth / 2, y: cy - tapeHeight / 2, w: tapeWidth, h: tapeHeight }, s.alt, k);

    const headingText = isNum(s.heading) ? String(Math.round(s.heading) % 360).padStart(3, '0') : '---';
    const box = 74 * k;
    ctx.fillStyle = SCREEN;
    ctx.fillRect(cx - box / 2, cy - radius * 0.97, box, 32 * k);
    ctx.strokeStyle = ink();
    ctx.lineWidth = 2 * k;
    ctx.strokeRect(cx - box / 2, cy - radius * 0.97, box, 32 * k);
    text(ctx, headingText, cx, cy - radius * 0.97 + 16 * k, ink(), 22 * k, 'center');

    const shown = cells(state, ind, s).filter(([label]) => /^(MACH|G|V\/S|FUEL)/.test(label));
    const width = radius * 1.1;
    drawStrip(ctx, { x: cx - width / 2, y: cy + radius * 0.72, w: width, h: 60 * k }, shown, k);
  }
}

function text(ctx, value, x, y, color, size, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function drawAttitude(ctx, area, pitch, roll, k, radius, blueBrown) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  const cx = area.x + area.w / 2;
  const cy = area.y + area.h / 2;

  // Not every airframe reports a horizon. Show that outright; a level one would be a false reading.
  if (!isNum(pitch) || !isNum(roll)) {
    text(ctx, 'NO ATTITUDE DATA', cx, cy, AMBER, 18 * k, 'center');
    ctx.restore();
    return;
  }

  const pxPerDeg = area.h / 50;
  const reach = Math.hypot(area.w, area.h);

  ctx.translate(cx, cy);
  ctx.rotate(-ROLL_SIGN * roll * Math.PI / 180);
  ctx.translate(0, PITCH_SIGN * pitch * pxPerDeg);

  const line = blueBrown ? '#fff' : ink();
  if (blueBrown) {
    ctx.fillStyle = GROUND;
    ctx.fillRect(-reach, 0, reach * 2, reach * 3);
  }
  ctx.fillStyle = blueBrown ? SKY : ink(0.22);
  ctx.fillRect(-reach, -reach * 3, reach * 2, reach * 3);
  ctx.strokeStyle = line;
  ctx.lineWidth = 2.5 * k;
  ctx.beginPath();
  ctx.moveTo(-reach, 0);
  ctx.lineTo(reach, 0);
  ctx.stroke();

  ctx.lineWidth = 1.5 * k;
  for (let deg = -90; deg <= 90; deg += 5) {
    if (deg === 0) continue;
    const y = -deg * pxPerDeg;
    const half = (deg % 10 === 0 ? 46 : 22) * k;
    ctx.setLineDash(deg < 0 ? [8 * k, 6 * k] : []);
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(half, y);
    ctx.stroke();
    if (deg % 10 === 0) {
      text(ctx, String(Math.abs(deg)), -half - 6 * k, y, line, 14 * k, 'right');
      text(ctx, String(Math.abs(deg)), half + 6 * k, y, line, 14 * k, 'left');
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Roll scale, fixed to the airframe, with a pointer that stays with the sky.
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.strokeStyle = line;
  ctx.lineWidth = 2 * k;
  for (const deg of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = deg * Math.PI / 180;
    const inner = radius - (deg % 30 === 0 ? 14 : 8) * k;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * inner, -Math.cos(a) * inner);
    ctx.lineTo(Math.sin(a) * radius, -Math.cos(a) * radius);
    ctx.stroke();
  }
  const pointer = -clamp(ROLL_SIGN * roll, -70, 70) * Math.PI / 180;
  ctx.fillStyle = line;
  ctx.beginPath();
  ctx.moveTo(Math.sin(pointer) * (radius - 16 * k), -Math.cos(pointer) * (radius - 16 * k));
  ctx.lineTo(Math.sin(pointer + .05) * (radius - 30 * k), -Math.cos(pointer + .05) * (radius - 30 * k));
  ctx.lineTo(Math.sin(pointer - .05) * (radius - 30 * k), -Math.cos(pointer - .05) * (radius - 30 * k));
  ctx.closePath();
  ctx.fill();

  // Aircraft symbol, outlined so it stays readable over the ladder.
  const symbol = () => {
    ctx.beginPath();
    ctx.moveTo(-70 * k, 0);
    ctx.lineTo(-26 * k, 0);
    ctx.lineTo(-26 * k, 12 * k);
    ctx.moveTo(70 * k, 0);
    ctx.lineTo(26 * k, 0);
    ctx.lineTo(26 * k, 12 * k);
    ctx.moveTo(-3 * k, 0);
    ctx.lineTo(3 * k, 0);
    ctx.stroke();
  };
  ctx.strokeStyle = SCREEN;
  ctx.lineWidth = 8 * k;
  symbol();
  ctx.strokeStyle = blueBrown ? AMBER : ink();
  ctx.lineWidth = 4 * k;
  symbol();
  ctx.restore();
}

function drawHeading(ctx, area, heading, k) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  if (!isNum(heading)) {
    text(ctx, 'HDG ---', area.w / 2, area.h / 2, ink(0.6), 18 * k, 'center');
    ctx.restore();
    return;
  }

  const pxPerDeg = area.w / 90;
  const cx = area.w / 2;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.strokeStyle = ink();
  ctx.lineWidth = 1.5 * k;
  for (let deg = Math.floor(heading / 5) * 5 - 50; deg <= heading + 50; deg += 5) {
    const x = cx + (deg - heading) * pxPerDeg;
    const norm = (deg + 360) % 360;
    ctx.beginPath();
    ctx.moveTo(x, area.h);
    ctx.lineTo(x, area.h - (norm % 10 === 0 ? 10 : 5) * k);
    ctx.stroke();
    if (norm % 30 === 0 || norm in names) {
      text(ctx, names[norm] ?? String(norm).padStart(3, '0'), x, area.h - 22 * k, ink(), 14 * k, 'center');
    }
  }

  const box = 62 * k;
  ctx.fillStyle = SCREEN;
  ctx.fillRect(cx - box / 2, 1, box, area.h - 12 * k);
  ctx.strokeStyle = ink();
  ctx.strokeRect(cx - box / 2, 1, box, area.h - 12 * k);
  text(ctx, String(Math.round(heading) % 360).padStart(3, '0'), cx, (area.h - 10 * k) / 2, ink(), 19 * k, 'center');
  ctx.restore();
}

function drawSpeedTape(ctx, area, ias, k) {
  drawTape(ctx, area, airspeed(ias), `IAS ${airspeedUnit()}`, 50, 2.2, 'left', k);
}

function drawAltitudeTape(ctx, area, alt, k) {
  const { step, pixels } = altitudeTape();
  drawTape(ctx, area, altitude(alt), `ALT ${altitudeUnit()}`, step, pixels, 'right', k);
}

function drawTape(ctx, area, value, label, step, pxPerUnit, side, k) {
  ctx.save();
  ctx.fillStyle = SCREEN;
  ctx.fillRect(area.x, area.y, area.w, area.h);
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();

  const cy = area.y + area.h / 2;
  const edge = side === 'left' ? area.x + area.w : area.x;
  const out = side === 'left' ? -1 : 1;
  const scale = pxPerUnit * k;

  if (isNum(value)) {
    const reach = area.h / 2 / scale;
    ctx.strokeStyle = ink();
    ctx.lineWidth = 1.5 * k;
    const first = Math.ceil((value - reach) / step) * step;
    for (let v = first; v <= value + reach; v += step) {
      if (v < 0 && side === 'left') continue;
      const y = cy - (v - value) * scale;
      ctx.beginPath();
      ctx.moveTo(edge, y);
      ctx.lineTo(edge + out * 9 * k, y);
      ctx.stroke();
      text(ctx, String(v), edge + out * 13 * k, y, ink(), 14 * k, side === 'left' ? 'right' : 'left');
    }
  }

  const boxHeight = 36 * k;
  ctx.fillStyle = SCREEN;
  ctx.fillRect(area.x + 2, cy - boxHeight / 2, area.w - 4, boxHeight);
  ctx.strokeStyle = ink();
  ctx.lineWidth = 2 * k;
  ctx.strokeRect(area.x + 2, cy - boxHeight / 2, area.w - 4, boxHeight);
  text(ctx, fmt(value), area.x + area.w / 2, cy, ink(), 21 * k, 'center');
  ctx.fillStyle = SCREEN;
  ctx.fillRect(area.x, area.y, area.w, 20 * k);
  text(ctx, label, area.x + area.w / 2, area.y + 11 * k, ink(0.6), 12 * k, 'center');
  ctx.restore();
}

function cells(state, ind, s) {
  const fuel = state['Mfuel, kg'];
  const capacity = state['Mfuel0, kg'];
  const share = isNum(fuel) && capacity > 0 ? fuel / capacity : null;
  const gear = state['gear, %'];
  const flaps = state['flaps, %'];
  const brake = state['airbrake, %'];
  const dim = ink(0.6);

  const shown = [
    ['MACH', fmt(state.M, 2), ink()],
    ['G', fmt(state.Ny, 1), Math.abs(state.Ny) > 7 ? AMBER : ink()],
    ['AOA', fmt(state['AoA, deg'], 1), ink()],
    [`V/S ${climbUnit()}`, fmt(climb(s.vs), 0), ink()],
    [`RALT ${altitudeUnit()}`, fmt(altitude(ind.radio_altitude), 0), ink()],
    ['FUEL', share === null ? '---' : `${Math.round(share * 100)}%`, share !== null && share < LOW_FUEL ? RED : ink()],
    ['GEAR', !isNum(gear) ? '---' : gear >= 100 ? 'DOWN' : gear <= 0 ? 'UP' : 'MOVE', !isNum(gear) || gear <= 0 ? dim : AMBER],
    ['FLAP', isNum(flaps) ? `${Math.round(flaps)}%` : '---', flaps > 0 ? AMBER : dim],
  ];
  if (isNum(brake)) shown.push(['BRK', brake > 0 ? 'OUT' : 'IN', brake > 0 ? AMBER : dim]);
  return shown;
}

function drawStrip(ctx, area, shown, k) {
  const perRow = area.w < 460 * k ? Math.ceil(shown.length / 2) : shown.length;
  const rows = Math.ceil(shown.length / perRow);
  const cellWidth = area.w / perRow;
  const cellHeight = area.h / rows;
  const compact = rows > 1;

  shown.forEach(([label, value, color], i) => {
    const x = area.x + (i % perRow) * cellWidth + cellWidth / 2;
    const y = area.y + Math.floor(i / perRow) * cellHeight;
    text(ctx, label, x, y + cellHeight * .26, ink(0.6), (compact ? 11 : 12) * k, 'center');
    text(ctx, value, x, y + cellHeight * .68, color, (compact ? 15 : 21) * k, 'center');
  });
}
