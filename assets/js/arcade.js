// Three small games on one canvas (320×240), shown on curved glass. All art and code are original.
import { R, sprite, write, pad, BLUE, RED, WINDUP, THROW, STANCE, SWING, CATCHER } from './sprites.js';
import { fx, music } from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('play');
const ctx = canvas.getContext('2d');
const status = $('playStatus');
const help = $('playHelp');
const box = $('arcade');
const held = new Set();
const touchy = matchMedia('(pointer: coarse)');          // a finger, not a keyboard
const startLine = () => touchy.matches ? 'TAP TO START' : 'PRESS SPACE OR TAP';

const best = key => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
const keep = (key, score) => { if (score > best(key)) try { localStorage.setItem(key, score); } catch {} showBests(); };
function showBests() {
  $('bestList').innerHTML = [['Night game', 'best-night', 'm'], ['Snake', 'best-snake', 'points'], ['Bricks', 'best-bricks', 'points']]
    .map(([name, key, unit]) => `<dt>${name}</dt><dd>${best(key) ? `${best(key)} ${unit}` : 'not yet'}</dd>`).join('');
}

// ───────────── drawing helpers ─────────────
function round(x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function neon(text, x, y, size, color) {
  ctx.font = `${size}px VT323`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = '#05081f';
  ctx.strokeText(text, x, y);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}
const blink = () => Math.floor(performance.now() / 500) % 2 === 0;

let sparks = [];
function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (.3 + Math.random() * .7);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .35 + Math.random() * .55, color });
  }
}
function moveSparks(dt) {
  sparks = sparks.filter(p => (p.life -= dt) > 0);
  for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 80 * dt; }
}

// ───────────── Night game: time your swing ─────────────
// error = when you swung minus the ideal moment, as a fraction of the throw
function swing(error) {
  const quality = 1 - Math.abs(error) / .16;
  if (quality <= 0) return { distance: 0, word: error < 0 ? 'TOO EARLY' : 'TOO LATE' };
  const distance = Math.round(35 + 105 * quality * quality);
  return { distance, word: distance >= 110 ? 'GONE!' : distance >= 75 ? 'DEEP!' : 'IN PLAY' };
}
console.assert(swing(0).distance === 140 && swing(.1).distance < swing(.05).distance && swing(-.3).word === 'TOO EARLY' && swing(.3).distance === 0, 'swing() is broken');

// the ballpark is painted once, then reused every frame
const park = (() => {
  const picture = document.createElement('canvas');
  picture.width = 320;
  picture.height = 240;
  const g = picture.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 112);
  sky.addColorStop(0, '#030819'); sky.addColorStop(.55, '#0b1b4a'); sky.addColorStop(1, '#2a3f96');
  g.fillStyle = sky; g.fillRect(0, 0, 320, 112);
  for (let i = 0; i < 70; i++) R(g, (i * 97 + 13) % 318, 26 + (i * 41) % 50, 1, 1, i % 6 ? '#4d68b0' : '#e9f1ff');
  g.fillStyle = '#e9f1ff'; g.beginPath(); g.arc(236, 44, 7, 0, 7); g.fill();
  g.fillStyle = '#0a1844'; g.beginPath(); g.arc(239, 41, 6, 0, 7); g.fill();
  for (const x of [34, 286]) {                          // light towers
    const halo = g.createRadialGradient(x, 46, 2, x, 46, 58);
    halo.addColorStop(0, 'rgba(255,244,205,.6)'); halo.addColorStop(1, 'rgba(255,244,205,0)');
    g.fillStyle = halo; g.fillRect(x - 58, -12, 116, 116);
    R(g, x - 2, 52, 4, 30, '#33477f');
    R(g, x - 14, 36, 28, 17, '#41589f');
    for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) R(g, x - 12 + i * 5, 39 + row * 7, 4, 4, '#fff7d6');
  }
  R(g, 0, 78, 320, 4, '#3a57a0');                       // roof edge, then the crowd
  R(g, 0, 82, 320, 36, '#0d1336');
  const shirts = ['#7f8fd6', '#d9668a', '#e3cd8f', '#58b3b0', '#9b7be0', '#c8d3f5'];
  for (let row = 0; row < 6; row++) for (let i = 0; i < 65; i++) {
    if ((i * 31 + row * 17) % 23 === 0) continue;       // an empty seat here and there
    const x = i * 5 - (row % 2) * 2 + ((i * 7 + row * 3) % 3) - 1, y = 84 + row * 5.6;
    R(g, x + 1, y, 2, 2, (i + row) % 3 ? '#e2b48f' : '#b98266');
    R(g, x, y + 2, 4, 3, shirts[(i * 13 + row * 5) % shirts.length]);
  }
  R(g, 0, 101, 320, 2, '#2a3a7a');
  R(g, 0, 118, 320, 22, '#0e3f36');                     // outfield wall and its signs
  R(g, 0, 118, 320, 2, '#ffd45a');
  g.font = '15px VT323'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [['RVL', '#b03a5c'], ['PLAY', '#2f56b8'], ['1UP', '#6d3fb0'], ['MCN', '#177a6a']].forEach(([text, color], i) => {
    R(g, 14 + i * 80, 123, 52, 12, color);
    g.fillStyle = '#fff'; g.fillText(text, 40 + i * 80, 130);
  });
  R(g, 0, 140, 320, 6, '#7d5634');                      // warning track and grass
  for (let i = 0; i < 8; i++) R(g, 0, 146 + i * 12, 320, 12, i % 2 ? '#1b6a3a' : '#217c44');
  g.globalCompositeOperation = 'lighter';               // the towers light the grass
  for (const x of [50, 270]) {
    const pool = g.createRadialGradient(x, 188, 4, x, 188, 120);
    pool.addColorStop(0, 'rgba(70,130,190,.22)'); pool.addColorStop(1, 'rgba(70,130,190,0)');
    g.fillStyle = pool; g.fillRect(0, 146, 320, 94);
  }
  g.globalCompositeOperation = 'source-over';
  const dirt = (x, y, rx, ry, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  dirt(74, 204, 44, 8, '#8f6035'); dirt(74, 202, 27, 5, '#ab7a46');
  dirt(226, 210, 80, 14, '#8f6035'); dirt(226, 209, 58, 9, '#a87545');
  R(g, 214, 206, 18, 4, '#f4f4f4');
  g.strokeStyle = 'rgba(244,244,244,.65)'; g.lineWidth = 1; g.strokeRect(195.5, 201.5, 18, 13);
  return picture;
})();

const night = {
  button: 'Swing', tip: 'Tap when the marker is green. 10 balls.',
  help: '<p><kbd>Space</kbd> <kbd>Enter</kbd> or a tap swings.</p><p>Swing when the marker is in the green. Ten balls, longest total wins.</p>',
  reset() { this.n = 0; this.total = 0; this.t = 0; this.swung = null; this.result = null; this.state = 'ready'; this.marks = []; this.trail = []; this.shake = 0; this.record = false; },
  next() {
    this.state = 'throw'; this.t = 0; this.swung = null; this.result = null; this.n++; this.trail = [];
    this.windup = .7 + Math.random() * .5;
    this.flight = .55 + Math.random() * .35;
  },
  press() {
    if (this.state === 'ready' || this.state === 'over') { this.reset(); this.next(); return; }
    if (this.state !== 'throw' || this.swung !== null || this.t < this.windup * .6) return;
    this.swung = this.t;
    this.result = swing((this.t - this.windup) / this.flight - 1);
    if (this.result.distance) this.finish();
  },
  finish() {
    this.result ??= { distance: 0, word: 'NO SWING' };
    this.total += this.result.distance;
    this.marks.push(this.result.distance > 0);
    this.state = 'after';
    this.t = 0;
    this.cheer = 0;
    this.trail = [];
    if (this.result.distance) { burst(204, 184, '#fff6c8', 22, 110); this.shake = this.result.distance >= 110 ? .4 : .2; }
    fx(this.result.distance >= 110 ? 'big' : this.result.distance ? 'hit' : 'miss');
    status.textContent = `Ball ${this.n}: ${this.result.word} ${this.result.distance} m. Total ${this.total} m.`;
  },
  step(dt) {
    this.shake = Math.max(0, this.shake - dt);
    if (this.state === 'ready' || this.state === 'over') return;
    this.t += dt;
    if (this.state === 'throw' && this.t > this.windup + this.flight * 1.2) this.finish();
    else if (this.state === 'after') {
      if (this.result.distance >= 110 && (this.cheer -= dt) <= 0) {       // fireworks for a long one
        this.cheer = .22;
        burst(40 + Math.random() * 240, 34 + Math.random() * 36, ['#ff93d0', '#7fe3ff', '#ffd45a', '#a58bff'][Math.floor(Math.random() * 4)], 30, 70);
      }
      if (this.t <= 1.7) return;
      if (this.n < 10) return this.next();
      this.state = 'over';
      this.record = this.total > best('best-night');
      keep('best-night', this.total);
      status.textContent = `Finished: ${this.total} m over 10 balls. Best ${best('best-night')} m.`;
    }
  },
  draw() {
    const jolt = this.shake * 14;
    ctx.setTransform(1, 0, 0, 1, Math.round((Math.random() - .5) * jolt), Math.round((Math.random() - .5) * jolt));
    ctx.drawImage(park, 0, 0);
    const after = this.state === 'after', hit = after && this.result.distance > 0;
    if (hit && this.result.distance >= 75) for (let i = 0; i < 7; i++) if (Math.random() < .3) R(ctx, Math.random() * 316, 84 + Math.random() * 30, 2, 2, '#fff');
    const thrown = this.state === 'throw' ? this.t >= this.windup : after;
    for (const x of [74, 212, 262]) { ctx.fillStyle = 'rgba(0,0,0,.34)'; ctx.beginPath(); ctx.ellipse(x, 206, 17, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    const pitcher = thrown ? THROW : WINDUP;
    const batting = hit ? this.t < .6 : this.state === 'throw' && this.swung !== null && this.t - this.swung < .35;
    sprite(ctx, pitcher, 60, 204 - pitcher.length * 2, BLUE, 2);
    sprite(ctx, CATCHER, 250, 182, BLUE, 2);
    sprite(ctx, batting ? SWING : STANCE, batting ? 196 : 200, 164, RED, 2);

    let ball;
    if (this.state === 'throw' && thrown) {
      const k = (this.t - this.windup) / this.flight;
      ball = [86 + 116 * k, 172 + 12 * k - 8 * Math.sin(Math.min(1, k) * Math.PI)];
    } else if (hit) {
      const k = Math.min(1, this.t / 1.2), far = this.result.distance / 140;
      ball = [202 - k * (40 + 180 * far), 184 - Math.sin(k * Math.PI * (1 - far * .45)) * (40 + 140 * far)];
    }
    if (ball) {
      this.trail.push(ball);
      if (this.trail.length > 9) this.trail.shift();
      this.trail.forEach(([x, y], i) => R(ctx, x + 1, y + 1, 3, 3, `rgba(190,230,255,${(i / 12).toFixed(2)})`));
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(ball[0] + 3, 207, 4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      round(ball[0], ball[1], 7, 7, 3, '#fff');
      R(ctx, ball[0] + 1, ball[1] + 2, 1, 3, '#e23b4e'); R(ctx, ball[0] + 5, ball[1] + 2, 1, 3, '#e23b4e');
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    ctx.fillStyle = 'rgba(3,8,26,.86)'; ctx.fillRect(0, 0, 320, 25);
    R(ctx, 0, 25, 320, 1, '#3a57a0');
    write(ctx, `BALL ${Math.max(1, this.n)}/10`, 6, 1, '#9fc0ff', 13);
    for (let i = 0; i < 10; i++) R(ctx, 6 + i * 7, 16, 5, 5, i < this.marks.length ? (this.marks[i] ? '#ffd45a' : '#6a4a86') : i === this.n - 1 ? '#fff' : '#22305e');
    neon(`${this.total} M`, 160, 13, 24, '#ffd45a');
    write(ctx, 'BEST', 314, 1, '#9fc0ff', 13, 'right');
    write(ctx, `${best('best-night')} M`, 314, 11, '#fff', 14, 'right');

    if ((this.state === 'throw' && thrown) || (after && this.swung !== null)) {     // timing bar
      const x = 80, w = 160, y = 224, mid = x + w / 1.2, zone = .16 / 1.2 * w;
      round(x - 6, y - 6, w + 12, 16, 5, 'rgba(3,8,26,.86)');
      R(ctx, x, y, w, 4, '#22305e');
      R(ctx, mid - zone, y, zone * 2, 4, '#2f9e6a');
      R(ctx, mid - zone / 3, y, zone * 2 / 3, 4, '#8dffc4');
      const k = Math.max(0, Math.min(1.2, ((this.swung ?? this.t) - this.windup) / this.flight));
      R(ctx, x + k / 1.2 * w - 1, y - 3, 3, 10, '#fff');
    }
    if (after) {
      const grow = Math.min(1, this.t * 6);
      neon(this.result.word, 160, 52, 22 + 18 * grow, this.result.distance >= 110 ? '#ff93d0' : this.result.distance ? '#ffd45a' : '#9fc0ff');
      if (this.result.distance) neon(`${this.result.distance} M`, 160, 78, 24, '#fff');
    }
    if (this.state === 'ready') {
      neon('NIGHT GAME', 160, 55, 44, '#7fe3ff');
      if (blink()) neon(startLine(), 160, 82, 18, '#fff');
    }
    if (this.state === 'over') {
      neon(`TOTAL ${this.total} M`, 160, 50, 34, '#ffd45a');
      if (this.record) neon('NEW BEST!', 160, 74, 22, '#ff93d0');
      if (blink()) neon(touchy.matches ? 'TAP TO PLAY AGAIN' : 'PRESS TO PLAY AGAIN', 160, 94, 16, '#fff');
    }
  }
};

// ───────────── Snake ─────────────
const COLS = 20, ROWS = 15;
function advance(body, dir, food) {
  const head = [body[0][0] + dir[0], body[0][1] + dir[1]];
  const ate = head[0] === food[0] && head[1] === food[1];
  const rest = ate ? body : body.slice(0, -1);
  const dead = head[0] < 0 || head[0] >= COLS || head[1] < 0 || head[1] >= ROWS || rest.some(([x, y]) => x === head[0] && y === head[1]);
  return { body: [head, ...rest], ate, dead };
}
console.assert(advance([[0, 0]], [-1, 0], [5, 5]).dead && advance([[1, 1]], [1, 0], [2, 1]).body.length === 2
  && !advance([[2, 2], [2, 3]], [1, 0], [9, 9]).dead, 'advance() is broken');

function freeCell(body) {
  let cell;
  do cell = [Math.floor(Math.random() * COLS), 2 + Math.floor(Math.random() * (ROWS - 2))];   // below the score bar
  while (body.some(([x, y]) => x === cell[0] && y === cell[1]));
  return cell;
}

const APPLE = ['...s.g.', '...sgg.', '.rr.rr.', 'rhrrrrr', 'rhrrrrr', '.rrrrr.', '..r.r..'];

const snake = {
  button: 'Start', tip: 'Swipe or use the arrows to steer.',
  help: '<p><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> steer. A swipe works too.</p><p><kbd>Space</kbd> starts.</p>',
  reset() { this.body = [[10, 7], [9, 7], [8, 7]]; this.dir = this.want = [1, 0]; this.food = [14, 7]; this.clock = 0; this.score = 0; this.state = 'ready'; },
  press() {
    if (this.state === 'over') this.reset();
    this.state = 'play';
  },
  turn(d) {
    if (this.state !== 'play') this.press();
    if (d[0] !== -this.dir[0] || d[1] !== -this.dir[1]) this.want = d;
  },
  step(dt) {
    if (this.state !== 'play') return;
    this.clock += dt;
    const every = Math.max(.07, .13 - this.score * .003);
    while (this.clock >= every) {
      this.clock -= every;
      this.dir = this.want;
      const next = advance(this.body, this.dir, this.food);
      if (next.dead) {
        this.state = 'over';
        fx('over');
        burst(this.body[0][0] * 16 + 8, this.body[0][1] * 16 + 8, '#ff93d0', 34, 90);
        keep('best-snake', this.score);
        status.textContent = `Game over: ${this.score} points. Best ${best('best-snake')}.`;
        return;
      }
      this.body = next.body;
      if (next.ate) {
        this.score++;
        fx('eat');
        burst(this.food[0] * 16 + 8, this.food[1] * 16 + 8, '#ff5c7c', 16, 70);
        this.food = freeCell(this.body);
        status.textContent = `${this.score} points.`;
      }
    }
  },
  draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const floor = ctx.createRadialGradient(160, 120, 20, 160, 120, 200);
    floor.addColorStop(0, '#0b1a44'); floor.addColorStop(1, '#030a1f');
    ctx.fillStyle = floor; ctx.fillRect(0, 0, 320, 240);
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) R(ctx, x * 16 + 7, y * 16 + 7, 2, 2, '#1b2f68');
    sprite(ctx, APPLE, this.food[0] * 16 + 1, this.food[1] * 16 + 1 + Math.round(Math.sin(performance.now() / 170)), { r: '#ff5c7c', h: '#ffc4d0', g: '#6ff0a8', s: '#b07d47' }, 2);
    for (let i = this.body.length - 1; i >= 0; i--) {
      const [x, y] = this.body[i], k = i / Math.max(1, this.body.length - 1);
      round(x * 16 + 1, y * 16 + 1, 14, 14, i ? 4 : 5, `hsl(${166 + k * 70} 82% ${i ? 58 - k * 16 : 74}%)`);
      R(ctx, x * 16 + 4, y * 16 + 3, 6, 2, 'rgba(255,255,255,.28)');
    }
    const [hx, hy] = this.body[0], [dx, dy] = this.dir;
    for (const side of [-1, 1]) R(ctx, hx * 16 + 7 + dx * 3 - side * dy * 3, hy * 16 + 7 + dy * 3 + side * dx * 3, 3, 3, '#04121f');
    ctx.fillStyle = 'rgba(3,8,26,.82)'; ctx.fillRect(0, 0, 320, 22);
    write(ctx, `SCORE ${pad(this.score, 3)}`, 6, 2, '#fff', 18);
    write(ctx, `BEST ${pad(best('best-snake'), 3)}`, 314, 2, '#9fc0ff', 18, 'right');
    if (this.state === 'play') return;
    round(60, 134, 200, 62, 10, 'rgba(3,8,26,.84)');
    neon(this.state === 'over' ? 'GAME OVER' : 'SNAKE', 160, 154, 32, this.state === 'over' ? '#ff93d0' : '#8dffc4');
    if (blink()) neon(this.state !== 'over' ? startLine() : touchy.matches ? 'TAP TO RETRY' : 'PRESS TO RETRY', 160, 180, 16, '#fff');
  }
};

// ───────────── Bricks ─────────────
const ROW_COLORS = ['#ff6fae', '#c58bff', '#8b9dff', '#5fd4ff', '#72f0c4'];
const bricks = {
  button: 'Launch', tip: 'Slide to move. Tap to launch.',
  help: '<p>Move with the pointer or <kbd>←</kbd><kbd>→</kbd>.</p><p><kbd>Space</kbd> or a tap launches the ball. Three balls.</p>',
  reset() { this.x = 160; this.lives = 3; this.score = 0; this.wave = 1; this.build(); this.park(); },
  build() { this.blocks = []; for (let row = 0; row < 5; row++) for (let col = 0; col < 10; col++) this.blocks.push({ x: 9 + col * 30.4, y: 34 + row * 13, row }); },
  park() { this.ball = { x: this.x, y: 214, vx: 0, vy: 0 }; this.state = 'ready'; this.trail = []; },
  press() {
    if (this.state === 'over') { this.reset(); return; }
    if (this.state !== 'ready') return;
    const speed = 150 + this.wave * 20;
    this.ball.vx = speed * (Math.random() < .5 ? -.55 : .55);
    this.ball.vy = -speed * .83;
    this.state = 'play';
  },
  move(x) { this.x = Math.max(24, Math.min(296, x)); },
  step(dt) {
    if (this.state === 'over') return;
    this.move(this.x + (held.has('right') - held.has('left')) * 240 * dt);
    const b = this.ball;
    if (this.state === 'ready') { b.x = this.x; return; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < 3) b.vx = Math.abs(b.vx);
    if (b.x > 317) b.vx = -Math.abs(b.vx);
    if (b.y < 26) b.vy = Math.abs(b.vy);
    if (b.vy > 0 && b.y >= 217 && b.y <= 228 && Math.abs(b.x - this.x) <= 27) {
      const speed = Math.hypot(b.vx, b.vy), angle = (b.x - this.x) / 27 * 1.05;   // edge hits fly wider
      b.vx = speed * Math.sin(angle);
      b.vy = -speed * Math.cos(angle);
      fx('tap');
    }
    const hit = this.blocks.findIndex(k => b.x > k.x - 3 && b.x < k.x + 30 && b.y > k.y - 3 && b.y < k.y + 13);
    if (hit >= 0) {
      const [gone] = this.blocks.splice(hit, 1);
      burst(gone.x + 14, gone.y + 5, ROW_COLORS[gone.row], 12, 65);
      fx('brick');
      b.vy = -b.vy;
      this.score += 10;
    }
    this.trail.push([b.x, b.y]);
    if (this.trail.length > 8) this.trail.shift();
    if (b.y > 246) {
      fx(this.lives > 1 ? 'miss' : 'over');
      if (--this.lives > 0) { this.park(); status.textContent = `${this.lives} balls left.`; }
      else {
        this.state = 'over';
        keep('best-bricks', this.score);
        status.textContent = `Game over: ${this.score} points. Best ${best('best-bricks')}.`;
      }
    } else if (!this.blocks.length) { this.wave++; this.build(); this.park(); status.textContent = `Wave ${this.wave}.`; }
  },
  draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dusk = ctx.createLinearGradient(0, 0, 0, 240);
    dusk.addColorStop(0, '#060a24'); dusk.addColorStop(1, '#1d0b3c');
    ctx.fillStyle = dusk; ctx.fillRect(0, 0, 320, 240);
    for (let i = 0; i < 50; i++) R(ctx, (i * 89 + 7) % 318, 100 + (i * 37) % 112, 1, 1, i % 5 ? '#3a3f8a' : '#cfd8ff');
    for (const k of this.blocks) {
      round(k.x, k.y, 28, 10, 3, ROW_COLORS[k.row]);
      R(ctx, k.x + 3, k.y + 1, 22, 2, 'rgba(255,255,255,.55)');
      R(ctx, k.x + 2, k.y + 8, 24, 1, 'rgba(0,0,30,.4)');
    }
    const paddle = ctx.createLinearGradient(this.x - 24, 0, this.x + 24, 0);
    paddle.addColorStop(0, '#7fe3ff'); paddle.addColorStop(1, '#ff93d0');
    ctx.save(); ctx.shadowColor = '#8b9dff'; ctx.shadowBlur = 10; round(this.x - 24, 221, 48, 8, 4, paddle); ctx.restore();
    this.trail.forEach(([x, y], i) => R(ctx, x - 2, y - 2, 4, 4, `rgba(160,220,255,${(i / 14).toFixed(2)})`));
    ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 8; round(this.ball.x - 3.5, this.ball.y - 3.5, 7, 7, 3.5, '#fff'); ctx.restore();
    ctx.fillStyle = 'rgba(3,8,26,.82)'; ctx.fillRect(0, 0, 320, 22);
    write(ctx, `SCORE ${pad(this.score, 4)}`, 6, 2, '#fff', 18);
    write(ctx, `WAVE ${this.wave}`, 160, 2, '#9fc0ff', 18, 'center');
    for (let i = 0; i < this.lives; i++) round(306 - i * 11, 7, 7, 7, 3.5, '#ff93d0');
    if (this.state === 'play') return;
    round(60, 134, 200, 62, 10, 'rgba(3,8,26,.84)');
    neon(this.state === 'over' ? 'GAME OVER' : 'BRICKS', 160, 154, 32, this.state === 'over' ? '#ff93d0' : '#7fe3ff');
    if (blink()) neon(this.state !== 'over' ? startLine() : touchy.matches ? 'TAP TO RETRY' : 'PRESS TO RETRY', 160, 180, 16, '#fff');
  }
};

// ───────────── curved glass: the flat picture on #play is shown bulged on #glass ─────────────
const BEND = 0.07;
// which point of the flat picture is seen at (x, y), both 0 to 1
function curve(x, y) {
  const dx = x - .5, dy = y - .5, f = 1 + BEND * 2 * (dx * dx + dy * dy);
  return [.5 + dx * f, .5 + dy * f];
}
console.assert(String(curve(.5, .5)) === '0.5,0.5' && curve(1, .5)[0] > 1 && curve(0, 0)[1] < 0, 'curve() is broken');

function curvedGlass(screen) {
  const gl = screen.getContext('webgl');
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, 'attribute vec2 at; varying vec2 uv; void main() { uv = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }'],
    [gl.FRAGMENT_SHADER, `precision mediump float; uniform sampler2D map; varying vec2 uv;
      void main() {
        vec2 d = uv - .5;
        vec2 p = .5 + d * (1. + ${BEND} * 2. * dot(d, d));                 // same curve as curve()
        vec2 fringe = d * .004;
        vec3 c = vec3(texture2D(map, p + fringe).r, texture2D(map, p).g, texture2D(map, p - fringe).b);
        c *= .86 + .14 * sin(fract(p.y * 240.) * 3.14159);                 // one scanline per game pixel
        c *= 1.08 - 1.3 * dot(d, d) * dot(d, d);                           // darker corners
        c += vec3(.05, .06, .14) * pow(max(0., 1. - length((uv - vec2(.3, .82)) * vec2(1.4, 2.6))), 2.);
        vec2 inside = smoothstep(vec2(0.), vec2(.006), p) * smoothstep(vec2(0.), vec2(.006), 1. - p);
        gl_FragColor = vec4(c * inside.x * inside.y, 1.);
      }`]
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
  return () => {
    const width = Math.round(screen.clientWidth * Math.min(2, devicePixelRatio)), height = Math.round(width * .75);
    if (screen.width !== width) { screen.width = width; screen.height = height; }
    gl.viewport(0, 0, width, height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
const showOnGlass = curvedGlass($('glass'));
if (showOnGlass) $('glassBox').classList.add('curved-glass');
else $('glass').remove();

// ───────────── picking, input and the loop ─────────────
const games = { night, snake, bricks };
let current = night;

const ICONS = {                                                 // 12×12 pixel art for the menu
  night: ['....wwww....', '..wwwwwwww..', '.wrwwwwwwrw.', '.wwrwwwwrww.', 'wwwrwwwwrwww', 'wwwrwwwwrwww', 'wwwrwwwwrwww', 'wwwrwwwwrwww', '.wwrwwwwrww.', '.wrwwwwwwrw.', '..wwwwwwww..', '....wwww....'],
  snake: ['............', '.......ggg..', '......ggkg..', '......gggg..', '......gg....', '..ggggg.....', '.gggggg...r.', '.gg......rrr', '.gg.......r.', '.ggggggg....', '..gggggg....', '............'],
  bricks: ['ppp.ppp.ppp.', 'ppp.ppp.ppp.', '............', '.vvv.vvv.vvv', '.vvv.vvv.vvv', '............', '............', '......ww....', '......ww....', '............', '...cccccc...', '............']
};
for (const tab of document.querySelectorAll('[data-game]')) {
  const icon = document.createElement('canvas');
  icon.width = icon.height = 24;
  icon.setAttribute('aria-hidden', 'true');
  sprite(icon.getContext('2d'), ICONS[tab.dataset.game], 0, 0, { w: '#ffffff', r: '#ff5c7c', g: '#6ff0a8', k: '#05081f', p: '#ff6fae', v: '#8b9dff', c: '#7fe3ff' }, 2);
  tab.prepend(icon);
  tab.addEventListener('click', () => choose(tab.dataset.game));
}

function choose(name) {
  current = games[name];
  current.reset();
  sparks = [];
  held.clear();
  box.dataset.playing = name;                    // the buttons under a thumb depend on the game
  document.querySelector('[data-pad="fire"]').textContent = current.button;
  help.innerHTML = touchy.matches ? `<p>${current.tip}</p>` : current.help;   // our own fixed text
  status.textContent = '';
  showBests();
  for (const tab of document.querySelectorAll('[data-game]')) tab.setAttribute('aria-pressed', String(tab.dataset.game === name));
  current.draw();
}
addEventListener('play', e => {                                  // a TV in the room was clicked
  music(null);                                                   // the games only make their own noises
  choose(Object.hasOwn(games, e.detail) ? e.detail : 'night');
  canvas.focus({ preventScroll: true });
});
box.addEventListener('close', () => { held.clear(); music('room'); });
box.querySelector('[data-sound]').addEventListener('click', () => canvas.focus({ preventScroll: true }));

const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'fire', enter: 'fire' };
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
function down(action) {
  if (action === 'fire') return current.press();
  held.add(action);
  current.turn?.(DIRS[action]);
}

canvas.addEventListener('keydown', e => {
  const action = KEYS[e.key.toLowerCase()];
  if (!action || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();                       // keep the page from scrolling under the game
  if (!e.repeat) down(action);
});
canvas.addEventListener('keyup', e => held.delete(KEYS[e.key.toLowerCase()]));
canvas.addEventListener('blur', () => held.clear());

let from = null;
canvas.addEventListener('pointerdown', e => {
  from = [e.clientX, e.clientY];
  canvas.focus({ preventScroll: true });
  if (!current.turn) current.press();
});
canvas.addEventListener('pointermove', e => {
  const x = e.offsetX / canvas.clientWidth, y = e.offsetY / canvas.clientHeight;
  current.move?.((showOnGlass ? curve(x, y)[0] : x) * 320);
});
canvas.addEventListener('pointerup', e => {
  if (!from || !current.turn) return;
  const dx = e.clientX - from[0], dy = e.clientY - from[1];
  from = null;
  if (Math.hypot(dx, dy) < 20) return current.press();
  current.turn(DIRS[Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')]);
});

for (const button of document.querySelectorAll('[data-pad]')) {
  const action = button.dataset.pad;
  button.addEventListener('pointerdown', e => { e.preventDefault(); down(action); });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, () => held.delete(action));
  button.addEventListener('click', e => { if (!e.detail) { down(action); setTimeout(() => held.delete(action), 140); } });  // keyboard
}

let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, (ms - last) / 1000 || 0);
  last = ms;
  if (!box.open) return;
  current.step(dt);
  moveSparks(dt);
  current.draw();
  for (const p of sparks) R(ctx, p.x, p.y, 2, 2, p.color);
  showOnGlass?.();
}
document.fonts.load('20px VT323').finally(() => choose('night'));
requestAnimationFrame(frame);
