// What plays on each TV. Every game and character here is original pixel art.
import * as THREE from 'three';
import { R, sprite, write, pad, field, BLUE, RED, WINDUP, THROW, STANCE, SWING, CATCHER } from './sprites.js';

// ───────────── the visitor: the owner's pixel portrait drops in on a random set ─────────────
const face = new Image();
face.src = '/assets/images/me-bare.png';                // 48×64, eyes near (17, 26) and (30, 26)
const SHOW = 3.4;                                       // seconds a visit lasts
const SHADES = ['#########################', '..#########....#########.', '...#######......#######..', '....#####........#####...'];
const visit = (t, from) => (t >= from && t <= from + SHOW ? t - from : null);
console.assert(visit(1, 5) === null && visit(6, 5) === 1 && visit(9, 5) === null, 'visit() is broken');

function cameo(ctx, age) {
  const { width: w, height: h } = ctx.canvas;
  ctx.imageSmoothingEnabled = false;
  R(ctx, 0, 0, w, h, '#071035');
  for (let y = 0; y < h; y += 6) R(ctx, 0, y + Math.floor(age * 20) % 6, w, 2, '#0e1a4e');
  const s = Math.max(2, Math.floor(h / 64));
  const bob = age > 0.3 ? Math.round(Math.abs(Math.sin(age * 5)) * -2) * s : 0;
  const x = Math.round(w / 2 - 24 * s + Math.sin(age * 2.6) * 2 * s), y = h - 64 * s + 2 * s + bob;
  if (face.naturalWidth) ctx.drawImage(face, x, y, 48 * s, 64 * s);
  const drop = Math.min(1, Math.max(0, (age - 0.4) / 1));           // the glasses come down onto the eyes
  const top = 25 - Math.round((1 - drop * drop) * 34);
  SHADES.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== '#') return;
    const shine = j === 1 && (i === 4 || i === 5 || i === 17 || i === 18);
    R(ctx, x + (11 + i) * s, y + (top + j) * s, s, s, shine ? '#ffffff' : j ? '#05060f' : '#ff93d0');
  }));
  if (age > 1.5 && (age > 2.1 || Math.floor(age * 8) % 2)) {
    R(ctx, 0, h - 9 * s, w, 9 * s, 'rgba(4,8,30,.82)');
    write(ctx, 'DEAL WITH IT', w / 2, h - 8.2 * s, '#ffffff', 7 * s, 'center');
  }
  if (age < 0.25 || age > SHOW - 0.2) for (let i = 0; i < 260; i++) R(ctx, Math.random() * w, Math.random() * h, 2 + Math.random() * 14, 2, Math.random() < .5 ? '#cfe4ff' : '#1c2a6a');
}

function screen(width, height, fps, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  let last = '';
  return {
    texture,
    update(t, boot = 0, age = null) {                   // age: how long the visitor has been on this set
      const frame = age === null ? `${Math.floor(t * fps)}:${boot.toFixed(2)}` : `me:${Math.floor(age * 20)}:${face.naturalWidth}`;
      if (frame === last) return;
      last = frame;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (age === null) draw(ctx, t, boot); else cameo(ctx, age);
      texture.needsUpdate = true;
    }
  };
}

// ───────────── main TV: street brawler with a bat ─────────────
const HERO = { c: '#2f6dff', s: '#f0bd92', k: '#10131c', j: '#eef3ff', w: '#e23b4e', b: '#222838', p: '#3c5fbf', q: '#10131c', x: '#e8b45f' };
const PUNK = { m: '#ff4d8d', s: '#d9a07a', k: '#10131c', v: '#6a3fb0', f: '#f0bd92', b: '#1b1f2b', q: '#47516b' };
const HURT = { m: '#fff', s: '#ffd6d6', k: '#10131c', v: '#ff7b7b', f: '#ffd6d6', b: '#7b3b3b', q: '#c06a6a' };
const HERO_TOP = ['.....cccc.........', '....cccccc........', '....cccccccc......', '.....ssss.........', '.....sskss........', '.....ssss.........', '......ss..........'];
const HERO_WALK = [
  [...HERO_TOP, '....jjjjjj....xx..', '...jwjjjjwj..xx...', '..jj.jjjj.jjxx....', '..ss.jjjj.ssx.....', '.....bbbb.........', '.....pppp.........', '....pppppp........', '....pp..pp........', '....pp..pp........', '....pp..pp........', '...qqq..qqq.......'],
  [...HERO_TOP, '....jjjjjj....xx..', '...jwjjjjwj..xx...', '..jj.jjjj.jjxx....', '..ss.jjjj.ssx.....', '.....bbbb.........', '.....pppp.........', '....pppppp........', '...ppp..ppp.......', '..ppp....pp.......', '..pp.....pp.......', '.qqq.....qqq......']
];
const HERO_SWING = [...HERO_TOP, '....jjjjjj........', '...jwjjjjwjjj.....', '...j.jjjj.jjssxxxx', '.....jjjj.....xxxx', '.....bbbb.........', '.....pppp.........', '....pppppp........', '...ppp..ppp.......', '..ppp....pp.......', '..pp.....pp.......', '.qqq.....qqq......'];
const PUNK_WALK = [
  ['......mm......', '.....mmmm.....', '.....mmmm.....', '.....ssss.....', '....sskss.....', '.....ssss.....', '......ss......', '....vvvvvv....', '...vvvvvvvv...', '..ss.vvvv.ss..', '..ff.vvvv.ff..', '.....bbbb.....', '.....qqqq.....', '....qqqqqq....', '....qq..qq....', '...qq....qq...', '...qq....qq...', '..kkk....kkk..'],
  ['......mm......', '.....mmmm.....', '.....mmmm.....', '.....ssss.....', '....sskss.....', '.....ssss.....', '......ss......', '....vvvvvv....', '...vvvvvvvv...', '..ss.vvvv.ss..', '..ff.vvvv.ff..', '.....bbbb.....', '.....qqqq.....', '.....qqqq.....', '.....qqqq.....', '.....qq.qq....', '.....qq.qq....', '....kkk.kkk...']
];
const FACE = ['..cccc...', '.cccccc..', '.cccccccc', '..ssss...', '..skssk..', '..ssss...', '...ss....', '.jjjjjj..'];

function brawler(ctx, t, glitch) {
  const cycle = t % 4, wave = Math.floor(t / 4);
  R(ctx, 0, 0, 320, 240, '#0b2130');

  // buildings scroll slowly behind a brick wall
  const far = t * 7, firstBuilding = Math.floor(far / 56);
  for (let i = 0; i < 7; i++) {
    const n = firstBuilding + i, x = n * 56 - far;
    R(ctx, x, 42, 53, 108, n % 2 ? '#123846' : '#17423f');
    for (let y = 52; y < 134; y += 20) for (let k = 0; k < 3; k++) R(ctx, x + 6 + k * 16, y, 10, 12, (n * 7 + y + k * 5) % 11 < 3 ? '#c9f79c' : '#245f5a');
  }
  const mid = t * 16, firstBrick = Math.floor(mid / 18);
  for (let row = 0; row < 4; row++) for (let i = -1; i < 19; i++) {
    const n = firstBrick + i;
    R(ctx, n * 18 - mid + (row % 2) * 9, 140 + row * 7, 17, 6, (n + row) % 5 ? '#3f6357' : '#4d7a68');
  }
  const signX = 330 - (t * 16) % 440;
  R(ctx, signX, 98, 74, 24, '#06121a'); R(ctx, signX, 98, 74, 2, '#6ff7ff'); write(ctx, 'ARCADE', signX + 37, 101, '#6ff7ff', 20, 'center');

  const near = t * 26, firstTile = Math.floor(near / 16);
  for (let row = 0; row < 12; row++) for (let i = -1; i < 22; i++) {
    const n = firstTile + i;
    R(ctx, n * 16 - near + (row % 2) * 8, 168 + row * 6, 15, 5, (n + row) % 2 ? '#1c6b69' : '#27897d');
  }

  // fighters
  const swinging = cycle > 2 && cycle < 2.5;
  const heroX = 84 + Math.sin(t * 1.3) * 8;
  let enemyX = cycle < 2 ? 320 - cycle * 90 : 140, enemyY = 138;
  if (cycle > 2.2) { const k = Math.min(1, (cycle - 2.2) / 1.1); enemyX = 140 + k * 200; enemyY = 138 - Math.sin(k * Math.PI) * 54; }
  R(ctx, heroX + 8, 190, 34, 4, 'rgba(0,0,0,.45)');
  R(ctx, enemyX + 6, 190, 30, 4, 'rgba(0,0,0,.45)');
  sprite(ctx, swinging ? HERO_SWING : HERO_WALK[Math.floor(t * 5) % 2], heroX, 138, HERO, 3);
  sprite(ctx, PUNK_WALK[cycle < 2 ? Math.floor(t * 6) % 2 : 0], enemyX, enemyY, cycle > 2.2 ? HURT : PUNK, 3);
  if (cycle > 2.1 && cycle < 2.5) {
    R(ctx, 134, 156, 26, 8, '#fff1a8'); R(ctx, 143, 147, 8, 26, '#fff1a8'); R(ctx, 139, 152, 16, 16, '#ffb03a');
    write(ctx, 'POW!', 160, 120, '#ffe45c', 28, 'center');
  }

  // fence and hedge in the foreground
  for (let x = 0; x < 150; x += 8) { R(ctx, x, 208 + (x * 7) % 6, 9, 16, '#2f8a3c'); R(ctx, x + 2, 204 + (x * 3) % 7, 6, 7, '#55c257'); }
  ctx.strokeStyle = '#d9f6ff'; ctx.lineWidth = 1.6; ctx.beginPath();
  for (let x = -24; x < 148; x += 10) { ctx.moveTo(x, 214); ctx.lineTo(x + 24, 238); ctx.moveTo(x + 24, 214); ctx.lineTo(x, 238); }
  ctx.stroke();
  R(ctx, 0, 213, 150, 2, '#f0fbff'); R(ctx, 148, 208, 4, 32, '#bcd9e6');

  // status bar
  R(ctx, 0, 0, 320, 42, '#06141c');
  R(ctx, 6, 5, 24, 24, '#ffd45a'); sprite(ctx, FACE, 9, 9, HERO, 2);
  write(ctx, 'RIVALDI', 36, 3, '#fff', 18);
  write(ctx, pad(1310 + wave * 200 + (cycle > 2.2 ? 200 : 0), 6), 100, 3, '#ffd45a', 18);
  R(ctx, 36, 23, 112, 8, '#6a1f24'); R(ctx, 36, 23, 92, 8, '#ffd45a');
  write(ctx, '×2', 154, 12, '#ff9cbc', 22);
  R(ctx, 178, 3, 32, 36, '#ffd45a'); R(ctx, 180, 5, 28, 32, '#2b0b0b');
  write(ctx, 'TIME', 194, 5, '#fff', 12, 'center'); write(ctx, pad(99 - (Math.floor(t) % 99), 2), 194, 15, '#ff7a66', 24, 'center');
  for (let y = 4; y < 40; y += 5) R(ctx, 215, y, 105, 3, y % 10 < 5 ? '#c98bff' : '#ff93dd');
  for (const bx of [224, 282]) for (let y = 12; y < 30; y += 3) for (let x = bx; x < bx + 30; x += 3) R(ctx, x, y, 3, 3, (x + y) % 2 ? '#ffb03a' : '#ffe494');

  if (glitch > 0) {                                      // the set loses its signal as you walk up to it
    const picture = ctx.canvas;
    for (let i = 0; i < 9 * glitch; i++) {
      const y = Math.random() * 240, h = 3 + Math.random() * 24;
      ctx.drawImage(picture, 0, y, 320, h, (Math.random() - .5) * 90 * glitch, y, 320, h);
    }
    for (let i = 0; i < 900 * glitch; i++) R(ctx, Math.random() * 320, Math.random() * 240, 1 + Math.random() * 5, 1, Math.random() < .5 ? '#cfe4ff' : '#0a1640');
    if (glitch > .45) {
      ctx.globalAlpha = Math.min(1, (glitch - .45) * 3);
      R(ctx, 0, 84, 320, 74, '#050b22');
      write(ctx, 'SIGNAL ERROR', 157, 92, '#ff3c8c', 46, 'center');
      write(ctx, 'SIGNAL ERROR', 163, 92, '#35d0ff', 46, 'center');
      write(ctx, 'SIGNAL ERROR', 160, 92, '#ffffff', 46, 'center');
      write(ctx, 'SWITCHING INPUT: DATA', 160, 136, '#a0d0ff', 20, 'center');
      ctx.globalAlpha = 1;
    }
  }
}

// ───────────── top TV: a night ballgame ─────────────

const PLAYS = [
  { name: 'HIT!', path: k => [100 - 80 * k, 92 - 40 * Math.sin(k * Math.PI * 0.9)] },
  { name: 'MISS!', path: k => [Math.min(124, 104 + 90 * k), 95] },
  { name: 'GONE!', path: k => [100 - 118 * k, 92 - 110 * k + 34 * k * k] }
];
function ballgame(ctx, t) {
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  field(ctx);

  const n = Math.floor(t / 3.2), u = t % 3.2, play = PLAYS[n % 3], done = u >= 1.6;
  const pitcher = u < 0.8 ? WINDUP : THROW;
  sprite(ctx, pitcher, 30, 100 - pitcher.length, BLUE);
  sprite(ctx, CATCHER, 124, 91, BLUE);
  if (u > 1.45 && u < 2.2) sprite(ctx, SWING, 98, 82, RED);
  else sprite(ctx, STANCE, 100, 82, RED);
  let ball;
  if (u >= 0.8 && !done) { const k = (u - 0.8) / 0.8; ball = [43 + 58 * k, 86 + 6 * k - 4 * Math.sin(k * Math.PI)]; }
  else if (done && u < 2.7) ball = play.path((u - 1.6) / 1.1);
  if (ball) { R(ctx, ball[0], ball[1], 3, 3, '#fff'); R(ctx, ball[0] + 1, ball[1] + 1, 1, 1, '#e23b4e'); }

  R(ctx, 0, 0, 160, 17, 'rgba(4,10,30,.85)');
  write(ctx, `RVL ${3 + Math.floor(n / 3)}`, 11, 4, '#ffd45a', 11);
  write(ctx, 'CPU 2', 149, 4, '#fff', 11, 'right');
  if (done && u < 2.9) write(ctx, play.name, 80, 24, '#ffd45a', 20, 'center');
}

// ───────────── upper left: space shooter ─────────────
const BLOB = ['...aaa...', '.aaaaaaa.', 'aaakkkaaa', 'aaakwkaaa', '.aaaaaaa.', '..a.a.a..', '.a..a..a.', 'a...a...a'];
const SHIP = ['.....w.....', '....www....', '....wbw....', '.r.wwbww.r.', '.wwwwwwwww.', 'wwwwwwwwwww', 'ww..www..ww'];
function shooter(ctx, t) {
  R(ctx, 0, 0, 256, 192, '#040818');
  for (let i = 0; i < 70; i++) R(ctx, (i * 97) % 256, (i * 53 + t * (14 + (i % 3) * 18)) % 192, 1, 1 + (i % 3), i % 5 ? '#6c82c8' : '#fff');
  const march = Math.sin(t * 0.9) * 26, shipX = 122 + Math.sin(t * 1.7) * 76, shot = (t * 1.6) % 1;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 6; col++) {
    if ((row * 6 + col + Math.floor(t / 1.25)) % 11 === 0) continue;
    sprite(ctx, BLOB, 46 + col * 30 + march, 30 + row * 22, { a: ['#ff5d8f', '#ffd45a', '#57e6c0'][row], k: '#10131c', w: '#fff' }, 2);
  }
  R(ctx, shipX + 10, 158 - shot * 120, 2, 9, '#fff6a8');
  sprite(ctx, SHIP, shipX, 164, { w: '#dfe8ff', b: '#4da3ff', r: '#ff4d6d' }, 2);
  write(ctx, `SCORE ${pad(4200 + t * 37, 5)}`, 18, 12, '#a0d0ff', 16);
  write(ctx, 'LIVES ▲▲', 238, 12, '#ff8fb0', 16, 'right');
}

// ───────────── lower left: snake, mostly dark like a warmed-down set ─────────────
function snake(ctx, t) {
  R(ctx, 0, 0, 256, 192, '#03100c');
  const route = i => {                                   // loop around a rectangle of cells
    const m = ((i % 40) + 40) % 40;
    return m < 14 ? [5 + m, 5] : m < 20 ? [19, 5 + m - 14] : m < 34 ? [19 - (m - 20), 11] : [5, 11 - (m - 34)];
  };
  const head = Math.floor(t * 7);
  for (let i = 0; i < 9; i++) { const [x, y] = route(head - i); R(ctx, x * 10 + 1, y * 10 + 1, 8, 8, i ? '#2bb673' : '#8dffc4'); }
  const [fx, fy] = route(Math.floor(head / 20) * 20 + 27);
  R(ctx, fx * 10 + 2, fy * 10 + 2, 6, 6, '#f4f2ea');
  write(ctx, 'CH 02', 14, 12, '#57ff9d', 20);
  write(ctx, 'AV-1', 242, 164, '#2f8f62', 16, 'right');
}

// ───────────── far left: bright robot runner ─────────────
const BOT = [
  ['....yy....', '....kk....', '..wwwwww..', '.wccccccw.', '.wcaccacw.', '.wccccccw.', '..wwwwww..', '...gggg...', '..wggggw..', '...k..k...', '..kk..kk..'],
  ['....yy....', '....kk....', '..wwwwww..', '.wccccccw.', '.wcaccacw.', '.wccccccw.', '..wwwwww..', '...gggg...', '..wggggw..', '....kk....', '....kkk...']
];
const GEM = ['..a..', '.aaa.', 'aaaaa', '.aaa.', '..a..'];
const wrap = (v, size) => ((v % size) + size) % size;
function runner(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, '#4b6cff'); sky.addColorStop(1, '#ffc9dd');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 256, 192);
  R(ctx, 206, 26, 24, 8, '#fff4c2'); R(ctx, 210, 22, 16, 16, '#fff4c2');
  for (let i = 0; i < 5; i++) {
    const x = wrap(i * 90 - t * 12, 450) - 120;
    for (let k = 0; k < 12; k++) R(ctx, x + k * 5, 146 - k * 5, 120 - k * 10, 5, i % 2 ? '#6a57c9' : '#8570de');
  }
  for (let i = 0; i < 6; i++) {
    const x = wrap(i * 58 - t * 30, 348) - 40;
    R(ctx, x + 10, 138, 4, 8, '#7a4a2a');
    for (let k = 0; k < 4; k++) R(ctx, x + k * 3, 130 - k * 9, 24 - k * 6, 10, k % 2 ? '#1f8a6a' : '#27a57c');
  }
  R(ctx, 0, 146, 256, 8, '#3fd08a'); R(ctx, 0, 154, 256, 38, '#5d3a66');
  for (let i = 0; i < 40; i++) R(ctx, wrap(i * 47 - t * 72, 268) - 6, 158 + (i * 29) % 30, 6, 3, '#8a5a8e');
  for (let i = 0; i < 4; i++) sprite(ctx, GEM, wrap(i * 70 + 40 - t * 72, 300) - 20, 78, { a: '#6ff7ff' }, 2);
  const hop = t % 2, jump = hop < 0.8 ? Math.sin(hop / 0.8 * Math.PI) * 46 : 0;
  const rock = wrap(80 + (0.4 - hop) * 180, 360);        // passes under the robot at the top of each hop
  R(ctx, rock + 3, 134, 12, 4, '#8a78c8'); R(ctx, rock, 138, 18, 8, '#5b4a86');
  sprite(ctx, BOT[jump ? 1 : Math.floor(t * 10) % 2], 74, 113 - jump, { y: '#ff4d6d', k: '#10131c', w: '#eef3ff', c: '#16305a', a: '#6ff7ff', g: '#ff9d3c' }, 3);
  sprite(ctx, ['.www.', 'rwwwr', 'wrwrw', 'rwwwr', '.www.'], 16, 16, { w: '#f4f2ea', r: '#e23b4e' }, 3);
  write(ctx, `× ${pad(27 + t / 2, 2)}`, 37, 12, '#fff', 22);
}

// ───────────── arcade cabinet: brick breaker ─────────────
function breaker(ctx, t) {
  R(ctx, 0, 0, 192, 256, '#07061c');
  const gone = Math.floor(t * 2) % 30;
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++)
    if ((col * 7 + row * 5) % 48 >= gone) R(ctx, 4 + col * 23, 30 + row * 12, 21, 9, ['#ff4d6d', '#ff8a3d', '#ffd45a', '#45e68a', '#4da3ff', '#a56bff'][row]);
  const wave = v => 1 - Math.abs((v % 2) - 1);
  const x = 8 + wave(t * 0.83) * 170, y = 110 + wave(t * 1.27) * 118;
  R(ctx, x, y, 6, 6, '#fff');
  R(ctx, Math.max(2, Math.min(150, x - 17)), 236, 40, 7, '#a0d0ff');
  write(ctx, `1UP ${pad(t * 110, 6)}`, 6, 4, '#fff', 18);
}

export function createScreens() {
  const screens = {
    main: screen(320, 240, 24, brawler),
    top: screen(320, 240, 20, ballgame),
    upper: screen(256, 192, 20, shooter),
    lower: screen(256, 192, 8, snake),
    far: screen(256, 192, 20, runner),
    arcade: screen(192, 256, 20, breaker)
  };
  const HOSTS = ['top', 'upper', 'lower', 'far', 'arcade'];
  const anyHost = () => HOSTS[Math.floor(Math.random() * HOSTS.length)];
  let host = anyHost(), from = 5;                        // the first visit comes after five seconds
  screens.cameo = null;                                  // the set the visitor is on right now
  screens.ready = face.decode().catch(() => {});
  screens.update = (t, boot, still) => {
    screens.main.update(t, boot);
    if (!still && t > from + SHOW) { host = anyHost(); from = t + 8 + Math.random() * 10; }
    const age = still ? 2.6 : visit(t, from);            // motion off: the visitor just stays
    screens.cameo = age === null ? null : screens[host];
    for (const name of HOSTS) screens[name].update(t, 0, name === host ? age : null);
  };
  return screens;
}
