// The secret signal: the owner's pixel portrait as a full-screen ASCII transmission, meme style.
// There is no video file. Every frame is drawn from one small grey picture. © 2026 Rivaldi.
import { music, soundOn, LEAD } from './sound.js';

const $ = id => document.getElementById(id);
const box = $('signal'), view = $('signalView'), ctx = view.getContext('2d');

const RAMP = ' .,:;-=+*ox#%@@';
const LOOP = 8;                                                // seconds, the same as the music
const CAPTIONS = [['WHEN THE QUERY', 'RUNS FIRST TRY'], ['THE NUMBERS MATCH', 'DEAL WITH IT'], ['ONE MORE GAME?', 'SURE.'],
  ['FRIDAY 5 PM', 'ONE QUICK REPORT?'], ['IT WORKS', 'DO NOT TOUCH IT']];

const tone = new Image();
tone.src = '/assets/images/me-tone.png';
const sample = document.createElement('canvas');
const s = sample.getContext('2d', { willReadFrequently: true });

// The grid fits whatever screen it is given: about 54 rows of characters, the portrait standing on the bottom edge
let W = 0, H = 0, CW = 9, CH = 15, COLS = 0, ROWS = 0, PIC, font = '15px VT323';
function layout() {
  const dpr = Math.min(devicePixelRatio, 2);
  W = Math.max(1, view.clientWidth);                        // client size: not squashed by the opening animation
  H = Math.max(1, view.clientHeight);
  view.width = W * dpr;
  view.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  CH = Math.max(9, H / 54);
  CW = CH * .6;
  COLS = Math.ceil(W / CW);
  ROWS = Math.ceil(H / CH);
  sample.width = COLS;
  sample.height = ROWS;
  const tall = Math.min(H * .98, W / .75 * 1.04);
  PIC = { x: (W - tall * .75) / 2, y: H - tall, w: tall * .75, h: tall };
  ctx.font = '100px VT323';
  font = `${100 * CW / (ctx.measureText('M').width || 50)}px VT323`;   // one character per cell
}

const noise = (x, y, k) => { const n = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return n - Math.floor(n); };
const ease = k => Math.min(1, Math.max(0, k));

// how the head moves at second `u` of the loop: a dance on the beat, a hold, a zoom punch, a nod
function pose(u) {
  const calm = u > 2.5 && u < 4 ? .2 : 1;
  const punch = u < 4 || u > 7.2 ? 0 : Math.max(0, 1 - (u - 4) / .45);
  return {
    x: Math.sin(u * Math.PI) * .035 * calm,                               // as fractions of the portrait's size
    y: -Math.abs(Math.sin(u * Math.PI * 2)) * .022 * calm,
    turn: Math.sin(u * Math.PI) * 4.5 * calm,
    zoom: 1 + punch * .2 + (u > 4 && u < 7.2 ? .05 : 0)
  };
}
// how far above the eyes the glasses still are, in portrait heights
const lift = u => u < 2.5 ? -1 : u < 4 ? -.7 * (1 - ((u - 2.5) / 1.5) ** 2) : u < 4.2 ? .012 : u < 7.2 ? 0 : -ease((u - 7.2) / .8);
console.assert(lift(0) === -1 && lift(5) === 0 && lift(2.6) < -.6 && lift(3.99) > -.02 && pose(4.01).zoom > 1.2 && pose(1).zoom === 1, 'signal timeline is broken');

// pixel sunglasses: u runs -1..1 across them, v 0..1 down them. 0 nothing, 1 frame and lens, 2 glint
function shades(u, v) {
  if (v < 0 || v > 1 || Math.abs(u) > 1) return 0;
  if (v < .2) return 1;                                                   // the top bar
  const d = Math.abs(u) - .52;
  if (Math.abs(d) > .42 - v * .2) return 0;
  return v > .3 && v < .7 && Math.abs(Math.sign(u) * d + .14 + (v - .5) * .34) < .05 ? 2 : 1;
}
console.assert(shades(0, .1) === 1 && shades(0, .5) === 0 && shades(.5, .5) > 0 && shades(1.2, .1) === 0, 'shades() is broken');

// a singing mouth: u and v run -1..1 across and down it. 0 nothing, 1 lips, 2 the dark inside
const mouth = (u, v) => (u * u + v * v > 1 ? 0 : u * u + v * v > .42 ? 1 : 2);
console.assert(mouth(0, 0) === 2 && mouth(.9, 0) === 1 && mouth(1, 1) === 0, 'mouth() is broken');

// With the sound on, a wide screen gets the whole band: two more walk in from the sides and sing.
// side: -1 left, 1 right, 0 the original (drawn last, in front). sings: is the mouth open on this step of the tune?
const BAND = [
  { side: -1, late: -.25, sway: 2.4, bob: 1, flip: -1, tag: 'ALSO ME', sings: step => step % 4 < 2 },
  { side: 1, late: .25, sway: .6, bob: 2.8, flip: 1, tag: 'STILL ME', sings: step => step % 2 === 1 },
  { side: 0, late: 0, sway: 1, bob: 1, flip: 1, tag: 'ME', sings: step => LEAD[step] > 0 }
];
// whose glasses do what: on the beat, a beat late, and the pair that never fits
function glasses(side, u) {
  if (!side) return { drop: lift(u), tilt: 0 };
  if (side < 0) return { drop: lift(Math.max(0, u - .2)), tilt: 0 };
  if (u < 4.4) return { drop: lift(Math.max(0, u - .35)), tilt: 0 };
  if (u < 5.4) return { drop: (u - 4.4) ** 2 * 1.4, tilt: (u - 4.4) * 1.3 };              // slipping off
  return { drop: u < 5.8 ? -.6 * (1 - ease((u - 5.4) / .4)) : lift(u), tilt: .32 };       // next pair: crooked
}
console.assert(glasses(0, 5).drop === 0 && glasses(1, 5.3).drop > .9 && glasses(1, 6.5).drop === 0 && glasses(1, 6.5).tilt > .3, 'the glasses gag is broken');

// meme lettering: white with a dark edge and coloured fringes
function caption(text, y, size, grow, x = W / 2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(grow, grow);
  ctx.font = `${size}px VT323`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size / 6;
  ctx.strokeStyle = '#040920';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = '#35d0ff'; ctx.fillText(text, -size / 22, 0);
  ctx.fillStyle = '#ff3c8c'; ctx.fillText(text, size / 22, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillText(text, 0, 0);
  ctx.restore();
}

let crew = 0;                                                  // 0 alone … 1 the whole band
function frame(time) {
  const loop = Math.floor(time / LOOP), u = time % LOOP, tick = Math.floor(time * 6), step = Math.floor(u * 4) % 32;
  const band = W > 860 && W > H * 1.2 && soundOn() ? 1 : 0;
  crew = Math.abs(band - crew) < .02 ? band : crew + (band - crew) * .2;    // they walk in, and out again
  const wideW = Math.min(PIC.w, W * .42);                                   // room for three

  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clearRect(0, 0, COLS, ROWS);
  const actors = BAND.filter(actor => !actor.side || crew).map(actor => {
    const p = pose((u + actor.late + LOOP) % LOOP);
    const w = actor.side ? wideW * .82 : PIC.w + (wideW - PIC.w) * crew, h = w / .75;
    const mid = W / 2 + actor.side * (wideW * .746 + (1 - crew) * W * .5);
    const x = mid - w / 2, y = H - h, pivot = { x: mid, y: y + h * .75 };
    const move = new DOMMatrix().translate(pivot.x + p.x * w * actor.sway, pivot.y + p.y * h * actor.bob)
      .rotate(p.turn * actor.sway).scale(p.zoom * actor.flip, p.zoom).translate(-pivot.x, -pivot.y);
    s.setTransform(new DOMMatrix().scale(1 / CW, 1 / CH).multiply(move));
    if (tone.naturalWidth) s.drawImage(tone, x, y, w, h);
    const { drop, tilt } = glasses(actor.side, u), angle = p.turn * actor.sway * Math.PI / 180 + tilt;
    return {                                                   // where this one's glasses and mouth are now
      ...actor, mid, h, drop: drop * h, cos: Math.cos(angle), sin: Math.sin(angle),
      eyes: move.transformPoint({ x: x + w * .49, y: y + h * .408 }), half: w * .27 * p.zoom, deep: h * .09 * p.zoom,
      lips: move.transformPoint({ x: x + w * .5, y: y + h * .625 }), jaw: w * .11 * p.zoom,
      gape: crew === 1 && actor.sings(step) ? h * .045 * p.zoom : 0
    };
  });
  const data = s.getImageData(0, 0, COLS, ROWS).data;

  const party = u > 4 && u < 7.2;
  ctx.fillStyle = party && Math.floor(u * 2) % 2 ? '#0d0a35' : '#040920';
  ctx.fillRect(0, 0, W, H);
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const glitch = u > 7.2 && u < 7.8;

  for (let y = 0; y < ROWS; y++) {
    let back = '', mid = '', bright = '', rim = '', glint = '';
    for (let x = 0; x < COLS; x++) {
      const px = (x + .5) * CW, py = (y + .5) * CH;
      let wears = 0, lip = 0;
      for (const a of actors) {
        const dx = px - a.eyes.x, dy = py - a.eyes.y - a.drop;
        wears ||= shades((dx * a.cos + dy * a.sin) / a.half, (dy * a.cos - dx * a.sin) / a.deep + .3);
        if (a.gape) lip ||= mouth((px - a.lips.x) / a.jaw, (py - a.lips.y) / a.gape);
      }
      rim += wears === 1 ? '#' : !wears && lip === 1 ? '@' : ' ';
      glint += wears === 2 ? '/' : ' ';
      const i = (y * COLS + x) * 4, alpha = data[i + 3], v = data[i] * alpha / 255;
      if (wears || lip) { back += ' '; mid += ' '; bright += ' '; }
      else if (alpha < 90) {
        const wave = Math.sin(x * .09 + y * .13 + tick * .25) + Math.sin(y * .23 - x * .04 - tick * .17) + noise(x, y, Math.floor(tick / 2)) * 1.6;
        back += wave > 2.3 ? '-' : wave > 1.6 ? ':' : wave > 1 ? '.' : ' ';
        mid += ' '; bright += ' ';
      } else {
        const ch = RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round(v / 255 * (RAMP.length - 1))))];
        back += ' ';
        mid += v < 150 ? ch : ' ';
        bright += v >= 150 ? ch : ' ';
      }
    }
    const shift = glitch && noise(0, y, tick) > .7 ? (noise(1, y, tick) - .5) * W * .12 : 0;
    for (const [text, colour] of [[back, party ? '#5b3fb0' : '#27428f'], [mid, '#5f93ef'], [bright, '#d5ebff'], [rim, '#ff93d0'], [glint, '#ffffff']]) {
      if (!text.trim()) continue;
      ctx.fillStyle = colour;
      ctx.fillText(text, shift, y * CH);
    }
  }

  if (u >= 4 && u < 4.25) {                                    // the flash when the glasses land
    ctx.fillStyle = `rgba(200,226,255,${.5 * (1 - (u - 4) / .25)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (!party && crew === 1) for (const a of actors) caption(a.tag, H - a.h * .11, Math.min(H * .07, 44), 1, a.mid);
  if (party) {                                                 // top and bottom lines, like any good meme
    const [top, bottom] = CAPTIONS[loop % CAPTIONS.length];
    const size = Math.min(W / 8.4, H * .13), grow = 1 + .3 * Math.max(0, 1 - (u - 4) * 5);
    caption(top, size * .75, size, grow);
    caption(bottom, H - size * .7, size, grow);
  }
}

let time = 0, paused = false, last = 0, request = 0;
const position = () => time % LOOP;

function labels() {
  const done = Math.round(position() / LOOP * 24);             // short enough for a phone
  $('signalState').textContent = paused ? 'PAUSED' : 'PLAYING';
  $('signalBar').textContent = `[${'='.repeat(done)}${'.'.repeat(24 - done)}]`;
  $('signalPause').textContent = (paused ? 'Play' : 'Pause') + (matchMedia('(pointer: coarse)').matches ? '' : ' [P]');   // no keys on a phone
}
function run(now) {
  request = requestAnimationFrame(run);
  if (now - last < 49) return;                                 // 20 frames a second
  if (!paused) time += Math.min(.5, (now - last) / 1000);
  last = now;
  frame(time);
  labels();
}
function replay() {
  crew = 0;
  time = 0;
  paused = false;
  music('meme', position);
}
function toggle() {
  paused = !paused;
  music(paused ? null : 'meme', position);
  labels();
}

addEventListener('signal', async () => {
  await document.fonts.load('20px VT323').catch(() => {});
  layout();
  replay();
  cancelAnimationFrame(request);
  last = performance.now();
  request = requestAnimationFrame(run);
});
box.addEventListener('close', () => { cancelAnimationFrame(request); music('room'); });
addEventListener('resize', () => { if (box.open) { layout(); frame(time); } });
box.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'p') toggle();
  if (e.key === '0') replay();
});
$('signalPause').addEventListener('click', toggle);
$('signalReplay').addEventListener('click', replay);
view.addEventListener('click', toggle);
