// Nuclear Escalation posture markers, drawn in one of three symbol sets.
//   NATO  - APP-6 style: framed symbol with the installation bar on top.
//   RUS   - Russian tactical-sign style: glyph with a Cyrillic abbreviation (ЗРК, РЛС, ПОСТ, СКЛ, АЭР).
//   SHAPE - the shapes from the original Nuclear Escalation maps.
const STYLE_KEY = 'wtmfd.neStyle';
export const STYLES = ['NATO', 'RUS', 'SHAPE'];

const COLOURS = {
  sam1: '#f07800',
  sam2: '#f07800',
  radar: '#00f078',
  outpost: '#00b4f0',
  depot: '#dc00f0',
  airfield: '#f0f000',
};

// Once the side is known, our sites are green and the enemy's red, like the game's own map.
const OWN = '#2bff5e';
const ENEMY = '#ff3b30';

const RUS_LABELS = { sam1: 'ЗРК-1', sam2: 'ЗРК-2', radar: 'РЛС', outpost: 'ПОСТ', depot: 'СКЛ', airfield: 'АЭР' };

let style = STYLES.find(s => s === localStorage.getItem(STYLE_KEY)) ?? STYLES[0];

export const postureStyle = () => style;

export function cycleStyle() {
  style = STYLES[(STYLES.indexOf(style) + 1) % STYLES.length];
  localStorage.setItem(STYLE_KEY, style);
}

// Top-down aircraft, nose up, fitting in a box of half-size s.
function plane(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * .14, -s * .55);
  ctx.lineTo(s * .14, -s * .15);
  ctx.lineTo(s, s * .2);
  ctx.lineTo(s, s * .38);
  ctx.lineTo(s * .14, s * .2);
  ctx.lineTo(s * .14, s * .62);
  ctx.lineTo(s * .45, s * .85);
  ctx.lineTo(s * .45, s);
  ctx.lineTo(0, s * .88);
  ctx.lineTo(-s * .45, s);
  ctx.lineTo(-s * .45, s * .85);
  ctx.lineTo(-s * .14, s * .62);
  ctx.lineTo(-s * .14, s * .2);
  ctx.lineTo(-s, s * .38);
  ctx.lineTo(-s, s * .2);
  ctx.lineTo(-s * .14, -s * .15);
  ctx.lineTo(-s * .14, -s * .55);
  ctx.closePath();
}

function polygon(ctx, sides, r, turn = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = turn + i * Math.PI * 2 / sides;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function missile(ctx, x, top, bottom, s) {
  ctx.beginPath();
  ctx.moveTo(x, bottom);
  ctx.lineTo(x, top);
  ctx.moveTo(x - s * .22, top + s * .3);
  ctx.lineTo(x, top);
  ctx.lineTo(x + s * .22, top + s * .3);
  ctx.stroke();
}

function label(ctx, text, x, y, size, align = 'left') {
  ctx.save();
  ctx.font = `700 ${size}px Consolas, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawShape(ctx, type, s) {
  if (type === 'airfield') {
    plane(ctx, s);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#000';
    ctx.stroke();
    return;
  }
  if (type === 'sam1') {
    ctx.beginPath();
    ctx.rect(-s * .8, -s * .8, s * 1.6, s * 1.6);
  } else if (type === 'sam2') {
    polygon(ctx, 4, s);
  } else if (type === 'radar') {
    polygon(ctx, 3, s, -Math.PI / 2);
  } else if (type === 'outpost') {
    polygon(ctx, 5, s * .9);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, s * .85, 0, Math.PI * 2);
  }
  ctx.stroke();
}

function drawNato(ctx, type, s) {
  const w = s * 1.15;
  const h = s * .8;
  ctx.beginPath();
  ctx.rect(-w, -h, w * 2, h * 2);
  ctx.stroke();
  // Installation indicator.
  ctx.fillRect(-w * .35, -h - s * .32, w * .7, s * .32);

  ctx.beginPath();
  if (type === 'sam1' || type === 'sam2') {
    // Air defence dome with a missile.
    ctx.ellipse(0, h, w * .75, h * .55, 0, Math.PI, 0);
    ctx.stroke();
    missile(ctx, 0, -h * .7, h * .45, s);
    label(ctx, type === 'sam1' ? '1' : '2', w + s * .25, -h * .4, s * .95);
  } else if (type === 'radar') {
    // Dish with emission zigzag.
    ctx.arc(-w * .2, h * .1, h * .6, Math.PI * .25, Math.PI * 1.25, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * .1, -h * .05);
    ctx.lineTo(w * .25, -h * .5);
    ctx.lineTo(w * .2, -h * .1);
    ctx.lineTo(w * .6, -h * .6);
    ctx.stroke();
  } else if (type === 'outpost') {
    // Observation post.
    polygon(ctx, 3, h * .75);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, h * .1, s * .12, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'depot') {
    // Supply: bar across the lower part of the frame.
    ctx.moveTo(-w, h * .45);
    ctx.lineTo(w, h * .45);
    ctx.stroke();
  } else {
    ctx.save();
    ctx.scale(.75, .75);
    plane(ctx, h * 1.1);
    ctx.fill();
    ctx.restore();
  }
}

function drawRus(ctx, type, s) {
  ctx.beginPath();
  if (type === 'sam1' || type === 'sam2') {
    // Launcher: rocket over its base.
    ctx.arc(0, s * .55, s * .7, Math.PI, 0);
    ctx.stroke();
    missile(ctx, 0, -s, s * .55, s * 1.2);
    ctx.beginPath();
    ctx.moveTo(-s * .25, -s * .2);
    ctx.lineTo(s * .25, -s * .2);
    ctx.stroke();
  } else if (type === 'radar') {
    // Dish on a mast.
    ctx.arc(0, -s * .2, s * .75, Math.PI * .1, Math.PI * .9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, s * .5);
    ctx.lineTo(0, s);
    ctx.moveTo(-s * .4, s);
    ctx.lineTo(s * .4, s);
    ctx.stroke();
  } else if (type === 'outpost') {
    // Post: flag on a staff.
    ctx.moveTo(-s * .4, s);
    ctx.lineTo(-s * .4, -s);
    ctx.lineTo(s * .6, -s * .6);
    ctx.lineTo(-s * .4, -s * .2);
    ctx.stroke();
  } else if (type === 'depot') {
    // Store: box with a diagonal.
    ctx.rect(-s * .8, -s * .6, s * 1.6, s * 1.2);
    ctx.moveTo(-s * .8, s * .6);
    ctx.lineTo(s * .8, -s * .6);
    ctx.stroke();
  } else {
    // Airfield: runway in a ring.
    ctx.arc(0, 0, s * .85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.lineWidth *= 1.6;
    ctx.moveTo(-s * .55, s * .3);
    ctx.lineTo(s * .55, -s * .3);
    ctx.stroke();
  }
  label(ctx, RUS_LABELS[type], s * 1.15, 0, s * .8);
}

export function drawPosture(ctx, markers, toScreen, size) {
  const s = Math.max(6, size);
  const draw = style === 'NATO' ? drawNato : style === 'RUS' ? drawRus : drawShape;
  for (const marker of markers) {
    const { x, y } = toScreen(marker.x, marker.y);
    const colour = marker.own === true ? OWN : marker.own === false ? ENEMY : COLOURS[marker.type] ?? '#fff';
    ctx.save();
    ctx.translate(x, y);
    // A dark outline under each symbol keeps it readable on any terrain.
    for (const [stroke, width] of [['rgba(0,0,0,.75)', s * .32], [colour, s * .16]]) {
      ctx.strokeStyle = stroke;
      ctx.fillStyle = stroke;
      ctx.lineWidth = width;
      ctx.save();
      draw(ctx, marker.type, s);
      ctx.restore();
    }
    ctx.restore();
  }
}
