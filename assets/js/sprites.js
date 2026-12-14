// Pixel-art helpers and sprites shared by the TV screens and the arcade. All original art.
export const R = (ctx, x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
export const sprite = (ctx, rows, x, y, colors, s = 1) => rows.forEach((row, j) => [...row].forEach((ch, i) => colors[ch] && R(ctx, x + i * s, y + j * s, s, s, colors[ch])));
export function write(ctx, str, x, y, color = '#fff', size = 16, align = 'left') {
  ctx.font = `${size}px VT323`; ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = '#000'; ctx.fillText(str, x + 1, y + 1);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
export const pad = (n, size) => String(Math.floor(n)).padStart(size, '0');

export const BLUE = { c: '#2f6dff', s: '#e8b48a', k: '#10131c', j: '#eef3ff', d: '#2b3350', p: '#c3cde4', g: '#9a5526', h: '#1c2f6b', m: '#0f1220' };
export const RED = { c: '#e23b4e', s: '#e8b48a', k: '#10131c', j: '#d7354a', d: '#2b3350', p: '#eef3ff', w: '#f0b968' };
export const WINDUP = ['....ccc.....', '...ccccc....', '...ccccccc..', '....ssss....', '....ssks....', '....ssss....', '...jjjj.....', '..gjjjjj....', '.ggjjjjjs...', '.ggjjjjjs...', '....jjjj....', '....dddd....', '....pppp....', '...ppppp....', '...pp.pppp..', '...pp...pp..', '...pp...kk..', '...pp.......', '...pp.......', '...pp.......', '...kk.......', '..kkk.......'];
export const THROW = ['.....ccc.....', '....ccccc....', '....ccccccc..', '.....ssss....', '.....ssks....', '.....ssss....', '....jjjj.....', '...jjjjjjss..', '..gjjjjj...s.', '.ggjjjj......', '.gg.jjj......', '....dddd.....', '...pppppp....', '..ppp..ppp...', '..pp.....pp..', '.pp......pp..', '.pp......pp..', 'pp.......pp..', 'kk.......kk..', 'kkk......kkk.'];
export const STANCE = ['..........ww', '.........ww.', '...ccc..ww..', '..ccccc.w...', 'ccccccc.w...', '..sssss.w...', '..skss.ww...', '..ssss.ss...', '...jjjjs....', '..jjjjjj....', '..jjjjjj....', '..jjjjjj....', '...dddd.....', '...pppp.....', '..pppppp....', '..pp..pp....', '.pp....pp...', '.pp....pp...', '.pp....pp...', '.pp....pp...', 'kkk...kkk...'];
export const SWING = ['..............', '..............', '.....ccc......', '....ccccc.....', '..ccccccc.....', '....sssss.....', '....skss......', '....ssss......', '....sjjjj.....', 'wwwwwsjjjj....', 'ww...jjjjj....', '......jjjj....', '.....dddd.....', '.....pppp.....', '....pppppp....', '...ppp..pp....', '...pp....pp...', '..pp......pp..', '..pp......pp..', '.kk........pp.', '...........kk.'];
export const CATCHER = ['....hhhh...', '...hhhhhh..', '...hmsmsh..', '...hsssh...', '..jjjjj....', 'gg.jjjjj...', 'gggjjjjjj..', 'gg..jjjj...', '..ppppppp..', '..ppp..pp..', '.pp.....pp.', 'kk......kkk'];

// night ballpark, 160×120 units
export function field(ctx) {
  ['#06102a', '#0a1a44', '#0f2a62', '#163a7c'].forEach((c, i) => R(ctx, 0, i * 13, 160, 13, c));
  for (const x of [12, 142]) {
    R(ctx, x + 3, 24, 2, 34, '#32447a'); R(ctx, x - 1, 20, 10, 6, '#47609c');
    for (let i = 0; i < 4; i++) R(ctx, x + i * 2, 21, 1, 4, '#fff6cf');
  }
  R(ctx, 0, 46, 160, 14, '#10163a');
  for (let i = 0; i < 320; i++) R(ctx, (i * 53) % 160, 47 + (i * 29) % 12, 1, 1, ['#6d7fc4', '#c75b7a', '#d8c58a', '#4fa3a0'][i % 4]);
  R(ctx, 0, 60, 160, 9, '#0f4a3a'); R(ctx, 0, 60, 160, 1, '#f2d35a');
  ['#8a2f4a', '#274b9c', '#7a5a12', '#1d6b52'].forEach((c, i) => R(ctx, 8 + i * 40, 62, 26, 5, c));
  for (let i = 0; i < 8; i++) R(ctx, 0, 69 + i * 7, 160, 7, i % 2 ? '#1d6b3c' : '#238047');
  R(ctx, 24, 98, 30, 3, '#9a6a3a'); R(ctx, 28, 101, 22, 2, '#82572f');
  R(ctx, 88, 101, 58, 4, '#9a6a3a'); R(ctx, 94, 105, 46, 3, '#82572f');
  R(ctx, 108, 102, 8, 2, '#f4f4f4');
}
