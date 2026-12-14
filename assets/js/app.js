// The portfolio itself: walking up to the TV, the curved screen, pop-ups and the shell.
// A plain script, so it keeps working even if the 3D room cannot load.
// © 2026 Rivaldi. All rights reserved (see LICENSE).
const root = document.documentElement;
const $ = id => document.getElementById(id);
const clamp = v => Math.min(1, Math.max(0, v));
const walk = $('walk'), tube = $('tube'), scroller = $('screen'), popup = $('popup'), lens = $('popupLens');
const arcadeBox = $('arcade'), signalBox = $('signal'), dbBox = $('db');
const state = window.roomState = { p: 0, visible: true, zooming: root.classList.contains('zoom') };   // room.js reads this

// ── The time in Jakarta, wherever the visitor is ──────────────────────────────
const WIB = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
window.jakarta = (date = new Date()) => Object.fromEntries(WIB.formatToParts(date).map(part => [part.type, part.value]));
console.assert(jakarta(new Date('2026-01-01T20:30:00Z')).hour === '03' && jakarta(new Date('2026-01-01T20:30:00Z')).day === '02', 'jakarta() is broken');

function tick() {
  const t = jakarta();
  $('clock').textContent = `Jakarta ${t.hour}:${t.minute}:${t.second}`;
}
tick();
setInterval(tick, 1000);

// ── Projects config ───────────────────────────────────────────────────────────
// Edit this array to highlight your projects (max 6). Set highlight: false to hide one.
const PROJECTS = [
  {
    highlight: true,
    file: 'paid-media.pdf',
    title: 'Performance Marketing Campaigns',
    kind: 'Paid media case studies',
    summary: 'Four anonymised campaigns on Google Ads and Meta Ads: app installs, sign-ups, service leads and online sales.',
    lead: 'Strategy, execution and results for four campaigns. Client names are withheld for confidentiality.',
    points: [
      ['Game app installs', '27,435 installs at $0.21 each, against a target of 15,000 at $0.30.'],
      ['Platform sign-ups', '71,980 registrations against a target of 40,000.'],
      ['Home service leads', 'Leads up 190% on the previous quarter, cost per lead down 56%.'],
      ['Online sales', 'Purchases up 2.5×, cost per purchase down 60%, 7× return on ad spend.']
    ],
    tags: ['Google Ads', 'Meta Ads', 'Paid media'],
    link: 'https://drive.google.com/file/d/1gaR0XgISgowpevMF8W_5RAM8r0hQuyqb/view?usp=sharing',
    linkLabel: 'Full case studies (PDF)'
  },
  {
    highlight: true,
    file: 'bangkok-airbnb.ipynb',
    title: 'Bangkok Airbnb Pricing and Demand',
    kind: 'Pricing analytics',
    summary: 'Which price, room type and neighbourhood combinations book most consistently?',
    lead: 'Capstone project at Purwadhika Digital School, written for a pricing and revenue management team.',
    points: [
      ['Data', '15,854 listings cleaned down to 14,839.'],
      ['Supply and demand', 'Entire homes are 56% of listings and 75% of demand.'],
      ['Best segment', 'Entire homes in Bang Rak and Khlong Toei at 1,200 to 2,400 THB a night.'],
      ['Location', 'Nightly price varies up to 8× between districts.']
    ],
    tags: ['Python', 'Pandas', 'Tableau'],
    link: 'https://github.com/rvldpw/Bangkok-Airbnb-Analysis',
    linkLabel: 'Notebook on GitHub'
  },
  {
    highlight: true,
    file: 'rfm-segments.ipynb',
    title: 'Customer Segmentation with RFM',
    kind: 'CRM analytics',
    summary: '5,942 customers sorted into 11 behaviour groups, each with an action.',
    lead: 'Recency, frequency and monetary value scored on the Online Retail II dataset (UCI, 2009 to 2011).',
    points: [
      ['Segments', '11 behaviour groups from 5,942 customers.'],
      ['CV-RFM', 'A second scoring pass that finds high-value customers hiding in mid-level groups.'],
      ['Actions', 'Protect the top group, grow the middle, win back at-risk customers at low cost.'],
      ['Roadmap', 'A 3-month retention and growth plan.']
    ],
    tags: ['Python', 'Pandas', 'Seaborn'],
    link: 'https://github.com/rvldpw/eBay-Customer-RFM-Analysis',
    linkLabel: 'Notebook on GitHub'
  },
  {
    highlight: true,
    file: 'narrative.ipynb',
    title: 'Epstein Files Public Narrative Analysis',
    kind: 'Social listening',
    summary: 'How sentiment and themes moved in the public conversation on X.',
    lead: 'A media intelligence exercise on scraped X posts: measure the mood, group the narratives, watch them shift.',
    points: [
      ['Sentiment', 'Posts scored positive, neutral or negative with VADER.'],
      ['Narratives', 'Keywords and n-grams used to group recurring themes.'],
      ['Trends', 'Changes in sentiment and topic momentum tracked across the conversation.']
    ],
    tags: ['Python', 'Pandas', 'NLTK'],
    link: 'https://github.com/rvldpw/Epstein-Files-Public-Narrative-Analysis',
    linkLabel: 'Notebook on GitHub'
  }
];
const SHOWN = PROJECTS.filter(p => p.highlight).slice(0, 6);

$('work').innerHTML = SHOWN.map((p, i) => `
  <li><button type="button" class="project" data-project="${i}" aria-haspopup="dialog">
    <span class="f" aria-hidden="true">~/projects/${p.file}</span>
    <span class="k">${String(i + 1).padStart(2, '0')} · ${p.kind}</span>
    <span class="t">${p.title}</span>
    <span class="s">${p.summary}</span>
    <span class="tags">${p.tags.map(tag => `<i>${tag}</i>`).join('')}</span>
    <span class="go">Details ↵</span>
  </button></li>`).join('');
$('treeProjects').innerHTML = SHOWN.map((p, i) =>
  `<li><button type="button" data-project="${i}" aria-haspopup="dialog" aria-label="${p.title}">${p.file}</button></li>`).join('');

// ── Curved screen (fisheye) ───────────────────────────────────────────────────
// An SVG displacement filter bends the real page, so text, links and inputs keep working.
const BEND = { x: 5.1, y: 4.2 };                       // larger = flatter

// Where the pixel drawn at (x, y) really comes from, in a w×h box
function warp(x, y, w, h) {
  const u = x / w * 2 - 1, v = y / h * 2 - 1;
  return [x + u * (v / BEND.x) ** 2 * w / 2, y + v * (u / BEND.y) ** 2 * h / 2];
}
console.assert(String(warp(50, 40, 100, 80)) === '50,40' && warp(100, 80, 100, 80)[0] > 100 && warp(0, 0, 100, 80)[1] < 0, 'warp() is broken');

// Draw the displacement map for one filter: red = x shift, green = y shift
function bendFilter(id, w, h) {
  const size = 256, map = document.createElement('canvas');
  map.width = map.height = size;
  const ctx = map.getContext('2d'), img = ctx.createImageData(size, size);
  const scale = 2 * Math.max(w / 2 / BEND.x ** 2, h / 2 / BEND.y ** 2);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) / size * w, y = (j + .5) / size * h;
    const [sx, sy] = warp(x, y, w, h);
    img.data.set([128 + (sx - x) / scale * 255, 128 + (sy - y) / scale * 255, 128, 255], (j * size + i) * 4);
  }
  ctx.putImageData(img, 0, 0);
  const filter = $(id), image = filter.querySelector('feImage');
  for (const node of [filter, image]) { node.setAttribute('width', w); node.setAttribute('height', h); }
  image.setAttribute('href', map.toDataURL());
  filter.querySelector('feDisplacementMap').setAttribute('scale', scale);
}

// Safari cannot run this kind of filter on page content, so it gets the curved frame only.
const canBend = !/AppleWebKit/.test(navigator.userAgent) || /Chrome\//.test(navigator.userAgent);
const phone = matchMedia('(max-width: 860px)');        // small screens stay flat: a curve only warps the words
let curve = true;
try { curve = localStorage.getItem('curve') !== 'off'; } catch {}

function bend(box, id) {
  const on = curve && canBend && !phone.matches;
  if (on) bendFilter(id, box.offsetWidth, box.offsetHeight);
  box.classList.toggle('curved', on);
  box.style.filter = on ? `url(#${id})` : '';
}

function drawBezel() {
  const w = tube.clientWidth, h = tube.clientHeight, bezel = $('bezel');
  bezel.setAttribute('viewBox', `0 0 ${w} ${h}`);
  // the visible picture ends where its source reaches the edge of the page
  let u = 1, v = 1;
  for (let i = 0; i < 6; i++) { u = 1 / (1 + (v / BEND.x) ** 2); v = 1 / (1 + (u / BEND.y) ** 2); }
  const inset = Math.min(w, h) * .022;
  const at = (a, b) => `${(w / 2 + a * (w / 2 - inset)).toFixed(1)} ${(h / 2 + b * (h / 2 - inset)).toFixed(1)}`;
  const steps = Array.from({ length: 25 }, (_, i) => i / 12 - 1);
  const inner = 'M' + [
    ...steps.map(t => at(t * u, -1 / (1 + (t * u / BEND.y) ** 2))),
    ...steps.map(t => at(1 / (1 + (t * v / BEND.x) ** 2), t * v)),
    ...steps.map(t => at(-t * u, 1 / (1 + (t * u / BEND.y) ** 2))),
    ...steps.map(t => at(-1 / (1 + (t * v / BEND.x) ** 2), -t * v))
  ].join('L') + 'Z';
  $('bezelMask').setAttribute('d', `M0 0H${w}V${h}H0Z${inner}`);
  $('bezelEdge').setAttribute('d', inner);
  bezel.style.display = curve && !phone.matches ? '' : 'none';
}

function shape() {
  root.style.setProperty('--bar', `${tube.querySelector('.titlebar').offsetHeight}px`);
  bend(tube, 'bulge');
  drawBezel();
  if (popup.open) bend(lens, 'bulge-popup');
}

function toggleCurve() {
  curve = !curve;
  try { localStorage.setItem('curve', curve ? 'on' : 'off'); } catch {}
  shape();
  $('curveBtn').textContent = `curve ${curve ? 'on' : 'off'} [V]`;
  return `screen curve ${curve ? 'on' : 'off'}`;
}

// The picture is bent, so hand a click to whatever is drawn under the pointer
function aimClick(box, event) {
  if (!event.isTrusted || !event.detail || !box.classList.contains('curved') || event.target.closest('.grip')) return;
  const r = box.getBoundingClientRect();
  const [x, y] = warp(event.clientX - r.left, event.clientY - r.top, r.width, r.height);
  const wanted = document.elementFromPoint(r.left + x, r.top + y)?.closest('a, button, input');
  if (!wanted || !box.contains(wanted) || wanted === event.target.closest('a, button, input')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  wanted.focus({ preventScroll: true, focusVisible: false });   // a mouse click: no keyboard ring
  if (wanted.tagName !== 'INPUT') wanted.click();
}
for (const box of [tube, lens]) box.addEventListener('click', event => aimClick(box, event), true);

// ── Pop-ups: projects, the hidden arcade, the secret signal and the database ──
let at = 0;
function openProject(i) {
  at = (i + SHOWN.length) % SHOWN.length;
  const p = SHOWN[at];
  $('popupKind').textContent = `${p.kind} · ${at + 1} of ${SHOWN.length}`;
  $('popupPath').textContent = `$ cat ~/projects/${p.file}`;
  $('popupTitle').textContent = p.title;
  $('popupTags').textContent = p.tags.join(' / ');
  $('popupLead').textContent = p.lead;
  $('popupPoints').innerHTML = p.points.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join('');
  $('popupLink').href = p.link;
  $('popupLink').textContent = `${p.linkLabel} ↗`;
  if (!popup.open) popup.showModal();
  lens.querySelector('.popup-in').scrollTop = 0;
  bend(lens, 'bulge-popup');
}
function openArcade(game = 'night') {
  if (!arcadeBox.open) arcadeBox.showModal();
  dispatchEvent(new CustomEvent('play', { detail: game }));
}
function openSignal() {
  if (!signalBox.open) signalBox.showModal();
  dispatchEvent(new Event('signal'));
}
async function openDatabase() {
  try { (await import('/assets/js/db.js')).open(); }
  catch (error) { print(`duckdb: could not start (${error.message})`); }
}
addEventListener('click', e => {
  if (e.target.closest?.('[data-signal]')) return openSignal();
  const card = e.target.closest?.('[data-project]');
  if (card) openProject(Number(card.dataset.project));
});
$('popupNext').addEventListener('click', () => openProject(at + 1));
$('secretBtn').addEventListener('click', () => openArcade());
for (const box of [popup, arcadeBox, signalBox, dbBox]) box.addEventListener('click', e => {
  // a click beside the pop-up closes it; the full-screen views only close with X or Esc
  const beside = box === popup && (e.target === box || e.target === box.firstElementChild);
  if (beside || e.target.closest('[data-close]')) box.close();
});

// ── Walking up to the TV ──────────────────────────────────────────────────────
const SECTIONS = ['now', 'background', 'projects', 'toolkit', 'contact'];
const BOOT = [
  'CH-01: signal lost',
  '[  OK  ] switched input to DATA',
  '[  OK  ] mounted /home/rivaldi',
  '[  OK  ] synced clock: Asia/Jakarta',
  '[  OK  ] loaded profile: BI Analyst, MCN',
  `[  OK  ] indexed ${SHOWN.length} projects`,
  '[  OK  ] reached target: data terminal',
  'mcn login: rivaldi'
];
const end = () => walk.offsetHeight - innerHeight;
const behavior = () => state.zooming ? 'smooth' : 'auto';
let inside = false, leaving = false, lastP = 0;

function reveal() {
  root.classList.add('inside');
  if (document.activeElement === document.body) scroller.focus({ preventScroll: true });   // arrows scroll the screen
}
function enter() {
  inside = true;
  root.classList.add('framed');
  if (state.zooming) window.transit.enter(BOOT, reveal);
  else reveal();
}
function leave() {
  inside = false;
  root.classList.remove('inside', 'framed');
  if (tube.contains(document.activeElement)) document.activeElement.blur();
  if (state.zooming) window.transit.leave();
}

// The room's buttons sit behind one switch
const roomToggle = $('roomToggle'), roomMenu = $('roomMenu');
function openMenu(open) {
  roomMenu.hidden = !open;
  roomToggle.setAttribute('aria-expanded', String(open));
}
roomToggle.addEventListener('click', () => openMenu(roomMenu.hidden));
addEventListener('click', e => { if (!e.target.closest?.('.room-nav') || e.target.closest('a')) openMenu(false); });
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || roomMenu.hidden) return;
  openMenu(false);
  roomToggle.focus();
});

function update() {
  const travel = end();
  const p = travel > 0 ? clamp(scrollY / travel) : 1;
  state.p = p;
  state.visible = p < .96;
  if (leaving && (p < .74 || p > lastP)) leaving = false;     // the walk back is over, or they turned round
  lastP = p;
  if (!inside && !leaving && p >= .86) enter();
  else if (inside && p < .74) leave();            // the gap stops it flickering at the edge
  const chrome = clamp(1 - p * 5);
  if (chrome < 1) openMenu(false);
  for (const el of document.querySelectorAll('[data-room-ui]')) { el.style.opacity = chrome; el.style.visibility = chrome ? '' : 'hidden'; }
}

function goTo(id, game) {
  if (id === 'arcade') return openArcade(game);
  if (id === 'signal') return openSignal();
  if (id === 'database') return openDatabase();
  if (id === 'top') {
    if (inside) { leaving = true; lastP = state.p; leave(); }   // the screen goes at once, then the camera walks back
    return scrollTo({ top: 0, behavior: behavior() });
  }
  const section = $(id);
  if (!section || !scroller.contains(section)) return;
  const away = scrollY < end() - 2;
  const header = tube.querySelector('.titlebar').offsetHeight;
  const top = id === 'now' ? 0 : section.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - header;
  scroller.scrollTo({ top, behavior: away ? 'auto' : behavior() });
  if (away) scrollTo({ top: end(), behavior: behavior() });
}
window.goTo = goTo;

addEventListener('click', e => {
  const link = e.target.closest?.('a[href^="#"]');
  if (!link) return;
  e.preventDefault();
  const id = link.hash.slice(1);
  goTo(id);
  if (!e.detail) $(id)?.focus({ preventScroll: true });      // keyboard users land in the section
});
tube.addEventListener('focusin', () => { if (state.p < .96) scrollTo(0, end()); });

// ── The shell: a small Linux-like one, with a read-only home folder ───────────
const HOME = '/home/rivaldi';
const DB_FILE = 'milb-game-logs.db';
const FOLDERS = {
  '': ['background.log', 'contact.txt', 'database', 'me.png', 'now.md', 'projects', 'toolkit.conf', '.arcade'],
  projects: SHOWN.map(p => p.file),
  database: ['README', DB_FILE]
};
const SECTION_OF = { 'now.md': 'now', 'background.log': 'background', 'toolkit.conf': 'toolkit', 'contact.txt': 'contact' };
const ALIAS = { about: 'now', job: 'now', current: 'now', past: 'background', experience: 'background',
  work: 'projects', skills: 'toolkit', tools: 'toolkit', inventory: 'toolkit', email: 'contact', hire: 'contact' };
const MANUAL = {
  help: 'help: list the commands',
  ls: 'ls [-a] [-l] [folder]: list files. -a shows hidden ones',
  cd: 'cd [folder]: change folder. cd .. goes up, cd alone goes home',
  cat: 'cat <file>: print a file',
  open: `open <file | 1-${SHOWN.length} | sql>: open it in the window`,
  tree: 'tree: every file at once',
  pwd: 'pwd: print the current folder',
  sql: 'sql: query the game-log database in your browser (DuckDB)',
  whoami: 'whoami: who this is',
  date: 'date: the time in Jakarta',
  neofetch: 'neofetch: the system card',
  history: 'history: what you typed',
  echo: 'echo <text>: say it back',
  uname: 'uname [-a]: system name',
  man: 'man <command>: what a command does',
  curve: 'curve: screen curve on or off',
  clear: 'clear: empty the output (Ctrl+L)',
  exit: 'exit: back to the room'
};

let cwd = '';                                              // '', 'projects' or 'database'
const path = () => (cwd ? `~/${cwd}` : '~');
const isFolder = (dir, name) => dir === '' && name !== '' && Object.hasOwn(FOLDERS, name);
const same = (names, name) => names.find(n => n.toLowerCase() === name.toLowerCase());

// Turns a typed path into { dir, file } inside the home folder, or null
function locate(text, from = cwd) {
  let rest = text, stack = from ? [from] : [];
  if (rest === '~' || rest.startsWith('~/')) { stack = []; rest = rest.slice(2); }
  else if (rest === HOME || rest.startsWith(`${HOME}/`)) { stack = []; rest = rest.slice(HOME.length + 1); }
  else if (rest.startsWith('/')) return null;
  for (const part of rest.split('/')) {
    if (part === '..') stack.pop();
    else if (part && part !== '.') stack.push(part);
  }
  if (stack.length > 2) return null;
  if (!stack.length) return { dir: '' };
  const top = same(FOLDERS[''], stack[0]);
  if (!top) return null;
  if (isFolder('', top)) {
    if (stack.length === 1) return { dir: top };
    const file = same(FOLDERS[top], stack[1]);
    return file ? { dir: top, file } : null;
  }
  return stack.length === 1 ? { dir: '', file: top } : null;
}
console.assert(locate('projects/..', '').dir === '' && locate('..', 'projects').dir === '' && locate('/etc', '') === null
  && locate(SHOWN[0].file, 'projects').file === SHOWN[0].file && locate(`~/database/${DB_FILE}`, 'projects').file === DB_FILE
  && locate('zzz', '') === null && locate('constructor', '') === null, 'locate() is broken');

// Tab completes a command or a path, as far as only one thing fits
function complete(line, from = cwd) {
  const words = line.split(' '), last = words.pop();
  const slash = last.lastIndexOf('/') + 1, head = last.slice(0, slash), tail = last.slice(slash);
  let pool;
  if (!words.length && !head) pool = [...Object.keys(MANUAL), ...FOLDERS[''].map(n => isFolder('', n) ? `${n}/` : n)];
  else {
    const folder = locate(head || '.', from);
    pool = folder && !folder.file ? FOLDERS[folder.dir].map(n => isFolder(folder.dir, n) ? `${n}/` : n) : [];
  }
  const hits = pool.filter(n => n.startsWith(tail) && (tail.startsWith('.') || !n.startsWith('.')));
  if (!tail && !head && !words.length) return { line, options: [] };
  if (hits.length === 1) return { line: [...words, head + hits[0]].join(' ') + (hits[0].endsWith('/') ? '' : ' '), options: [] };
  let common = hits[0] ?? '';
  while (common && !hits.every(n => n.startsWith(common))) common = common.slice(0, -1);
  return { line: common.length > tail.length ? [...words, head + common].join(' ') : line, options: hits };
}
console.assert(complete('cat no', '').line === 'cat now.md ' && complete('cd pro', '').line === 'cd projects/'
  && complete('neof', '').line === 'neofetch ' && complete('zz', '').line === 'zz', 'complete() is broken');

const typed = [];
let back = 0;

// content is a string, or a list of pieces where [text, class] is a coloured one
function print(content, echo) {
  const line = document.createElement('p');
  if (echo) {
    const prompt = document.createElement('b');
    prompt.textContent = `rivaldi@mcn:${path()}$ `;
    line.append(prompt);
  }
  for (const piece of typeof content === 'string' ? [content] : content) {
    if (typeof piece === 'string') { line.append(piece); continue; }
    const span = document.createElement('span');
    span.textContent = piece[0];
    span.className = piece[1];
    line.append(span);
  }
  const log = $('log');
  log.append(line);
  while (log.childElementCount > 120) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}

function setFolder(dir) {
  cwd = dir;
  $('cwd').textContent = $('ps1path').textContent = path();
}
const kind = (dir, name) => isFolder(dir, name) ? 'dir' : name === 'me.png' || name.endsWith('.db') ? 'img' : name.startsWith('.') ? 'hid' : 'file';
const label = (dir, name) => [name + (isFolder(dir, name) ? '/' : ''), kind(dir, name)];

function listing(dir, all, long) {
  const names = FOLDERS[dir].filter(n => all || !n.startsWith('.'));
  if (!long) return [names.flatMap((n, i) => (i ? ['  ', label(dir, n)] : [label(dir, n)]))];
  return [`total ${names.length}`, ...names.map(n => [`${isFolder(dir, n) ? 'drwxr-xr-x' : '-r--r--r--'}  rivaldi  `, label(dir, n)])];
}
function tree() {
  const lines = ['.'];
  const walkDir = (dir, indent) => {
    const names = FOLDERS[dir].filter(n => !n.startsWith('.'));
    names.forEach((n, i) => {
      const lastOne = i === names.length - 1;
      lines.push([`${indent}${lastOne ? '└── ' : '├── '}`, label(dir, n)]);
      if (isFolder(dir, n)) walkDir(n, `${indent}${lastOne ? '    ' : '│   '}`);
    });
  };
  walkDir('', '');
  return lines;
}

function openTarget({ dir, file }) {
  if (!file) {
    if (dir === 'database') return openTarget({ dir, file: DB_FILE });
    goTo(dir === 'projects' ? 'projects' : 'now');
    return [];
  }
  if (dir === 'projects') { openProject(FOLDERS.projects.indexOf(file)); return []; }
  if (dir === 'database') { openDatabase(); return ['opening duckdb…']; }
  if (file === 'me.png') { openSignal(); return ['tuning in…']; }
  if (file === '.arcade') { openArcade(); return ['you found it']; }
  goTo(SECTION_OF[file]);
  return [];
}

function contents({ dir, file }) {
  if (dir === 'projects') {
    const p = SHOWN[FOLDERS.projects.indexOf(file)];
    return [`# ${p.title}`, p.lead, ...p.points.map(([name, text]) => `- ${name}: ${text}`), `open ${file} for the pop-up`];
  }
  if (file === DB_FILE) return [`cat: ${file}: binary file. Try: sql`];
  if (file === 'README') return ['Game logs from 2021 to 2026: batting, pitching, fielding and single pitches.',
    'Public files on Hugging Face: rvlpw/milb-game-logs', 'Type sql to query them in your browser.'];
  if (file === 'me.png') return openTarget({ dir, file });
  if (file === '.arcade') return ['# hidden file. run it with: open .arcade'];
  goTo(SECTION_OF[file]);
  return $(SECTION_OF[file]).innerText.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('rivaldi@mcn'));
}

// Runs one command line and returns what to print
function execute(text) {
  const [name, ...args] = text.trim().split(/\s+/);
  const command = name.toLowerCase();
  const flags = args.filter(a => a.startsWith('-')).join('');
  const rest = args.filter(a => !a.startsWith('-'));
  const [arg = ''] = rest;
  const missing = () => [`${command}: ${arg}: No such file or directory`];
  switch (command) {
    case 'help': return ['ls  cd  cat  open  tree  pwd  sql  whoami  date', 'neofetch  history  echo  uname  man  curve  clear  exit',
      `try: cat now.md, open 1, cd projects, ls -a, man ls`];
    case 'man': return [Object.hasOwn(MANUAL, arg) ? MANUAL[arg] : arg ? `No manual entry for ${arg}` : 'What manual page do you want?'];
    case 'ls': case 'll': case 'dir': {
      const target = locate(arg || '.');
      if (!target) return missing();
      if (target.file) return [target.file];
      return listing(target.dir, flags.includes('a'), flags.includes('l') || command === 'll');
    }
    case 'tree': return tree();
    case 'cd': {
      if (!arg) { setFolder(''); return []; }
      const target = locate(arg);
      if (!target) return missing();
      if (target.file) return [`cd: ${arg}: Not a directory`];
      setFolder(target.dir);
      if (target.dir === 'projects') goTo('projects');
      return target.dir === 'database' ? ['type sql to query the database'] : [];
    }
    case 'cat': case 'less': case 'more': case 'head': {
      if (!rest.length) return [`${command}: missing file operand`];
      return rest.flatMap(one => {
        const target = locate(one);
        if (!target) return [`${command}: ${one}: No such file or directory`];
        return target.file ? contents(target) : [`${command}: ${one}: Is a directory`];
      });
    }
    case 'open': case 'xdg-open': {
      if (!arg) return ['open: missing file operand'];
      if (/^\d+$/.test(arg)) return SHOWN[arg - 1] ? openTarget({ dir: 'projects', file: SHOWN[arg - 1].file }) : [`open: there is no project ${arg}`];
      if (['sql', 'db'].includes(arg.toLowerCase())) return execute('sql');
      if (['signal', 'arcade'].includes(arg.toLowerCase())) return execute(arg);
      const target = locate(arg) ?? locate(arg, '') ?? locate(`projects/${arg}`, '');
      if (target) return openTarget(target);
      return Object.hasOwn(ALIAS, arg) ? (goTo(ALIAS[arg]), []) : missing();
    }
    case 'sql': case 'duckdb': case 'sqlite3': case 'psql': openDatabase(); return ['opening duckdb…'];
    case 'signal': case 'meme': openSignal(); return ['tuning in…'];
    case 'arcade': case 'play': openArcade(); return ['you found it'];           // not in help on purpose
    case 'pwd': return [cwd ? `${HOME}/${cwd}` : HOME];
    case 'whoami': return ['rivaldi: Business Intelligence Analyst, MCN, PT Adtree Digital Indonesia'];
    case 'hostname': return ['mcn'];
    case 'uname': return [flags.includes('a') ? 'Linux mcn 6.8.0-rvl #1 SMP crt x86_64 GNU/Linux' : 'Linux'];
    case 'date': { const t = jakarta(); return [`${t.weekday} ${t.month} ${t.day} ${t.hour}:${t.minute}:${t.second} WIB ${t.year}`]; }
    case 'neofetch': goTo('now'); return ['rivaldi@mcn: see the card at the top of the screen'];
    case 'history': return typed.map((line, i) => `${String(i + 1).padStart(3)}  ${line}`);
    case 'echo': return [args.join(' ').replace(/^(["'])(.*)\1$/, '$2')];
    case 'clear': $('log').replaceChildren(); return [];
    case 'curve': return [toggleCurve()];
    case 'exit': case 'logout': goTo('top'); return [];
    case 'sudo': return ['rivaldi is not in the sudoers file. This incident will be reported.'];
    case 'rm': case 'mv': case 'cp': case 'touch': case 'mkdir': case 'nano': case 'vim': return [`${command}: Read-only file system`];
  }
  if (!args.length) {                                     // a file, folder, number or nickname on its own opens it
    if (/^\d+$/.test(command) && SECTIONS[command - 1]) { goTo(SECTIONS[command - 1]); return []; }
    const target = locate(name) ?? locate(name, '');
    if (target) return openTarget(target);
    if (Object.hasOwn(ALIAS, command)) { goTo(ALIAS[command]); return []; }
    if (SECTIONS.includes(command)) { goTo(command); return []; }
  }
  return [`${name}: command not found. Type help.`];
}

function enterLine(text) {
  if ($('prompt').classList.contains('min')) sizeShell(null);   // the answer has to be visible
  typed.push(text);
  back = typed.length;
  print(text, true);
  for (const line of execute(text)) print(line);
}
$('prompt').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('cmd').value.trim();
  $('cmd').value = '';
  if (text) enterLine(text);
});
$('quick').addEventListener('click', e => {
  const button = e.target.closest('[data-run]');
  if (button) enterLine(button.dataset.run);
});
$('cmd').addEventListener('keydown', e => {
  const input = $('cmd');
  if (e.key === 'Tab' && !e.shiftKey && input.value) {
    const { line, options } = complete(input.value);
    if (line === input.value && !options.length) return;       // nothing to complete: Tab moves focus as usual
    e.preventDefault();
    if (options.length > 1 && line === input.value) { print(input.value, true); print(options.join('  ')); }
    input.value = line;
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    back = Math.max(0, Math.min(typed.length, back + (e.key === 'ArrowUp' ? -1 : 1)));
    input.value = typed[back] ?? '';
  }
  if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); $('log').replaceChildren(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'c' && input.selectionStart === input.selectionEnd) {
    e.preventDefault();
    print(`${input.value}^C`, true);
    input.value = '';
  }
});
$('curveBtn').addEventListener('click', () => print(toggleCurve()));

// ── Shell size: drag the line on top of it, or use its two buttons ────────────
const panel = $('prompt'), grip = $('grip');
function sizeShell(size) {                     // 'min', 'max', null (normal) or an output height in px
  const px = typeof size === 'number';
  panel.classList.toggle('min', size === 'min');
  panel.classList.toggle('max', size === 'max');
  panel.classList.toggle('sized', px);
  panel.style.setProperty('--log-h', px ? `${size}px` : '');
  for (const [id, name, label] of [['shellMin', 'min', 'Minimise'], ['shellMax', 'max', 'Maximise']]) {
    $(id).setAttribute('aria-pressed', String(size === name));
    $(id).title = size === name ? 'Restore' : label;
  }
  $('log').scrollTop = $('log').scrollHeight;
}
const toggleSize = name => sizeShell(panel.classList.contains(name) ? null : name);
$('shellMin').addEventListener('click', () => toggleSize('min'));
$('shellMax').addEventListener('click', () => toggleSize('max'));
grip.addEventListener('dblclick', () => toggleSize('max'));
grip.addEventListener('pointerdown', e => {
  if (e.button) return;
  e.preventDefault();
  const from = e.clientY, start = $('log').offsetHeight;       // 0 while minimised
  grip.setPointerCapture(e.pointerId);
  grip.onpointermove = move => {
    const height = Math.round(start + from - move.clientY);
    sizeShell(height < 36 ? 'min' : height);                   // CSS stops it at the title bar
  };
  grip.onlostpointercapture = () => { grip.onpointermove = null; };
});
grip.addEventListener('keydown', e => {
  const height = $('log').offsetHeight;
  const size = { ArrowUp: height + 40, ArrowDown: height > 76 ? height - 40 : 'min', Home: 'min', End: 'max',
    Enter: panel.classList.contains('max') ? null : 'max' }[e.key];
  if (size === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  sizeShell(size);
});

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (popup.open) {
    if (e.key === 'ArrowRight') openProject(at + 1);
    if (e.key === 'ArrowLeft') openProject(at - 1);
    return;
  }
  if (arcadeBox.open || signalBox.open || dbBox.open || e.target.closest?.('input, textarea, select, canvas')) return;
  const key = e.key.toLowerCase();
  if (key === 'v') print(toggleCurve());
  else if (key === 'r') goTo('top');
  else if (SECTIONS[key - 1]) goTo(SECTIONS[key - 1]);
});

// ── File tree highlight ───────────────────────────────────────────────────────
const links = [...$('menu').querySelectorAll('a[href^="#"]:not([href="#top"])')];
function spy() {
  const line = innerHeight * .45;
  let section = SECTIONS[0];
  for (const id of SECTIONS) if ($(id).getBoundingClientRect().top < line) section = id;
  if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) section = 'contact';
  for (const a of links) a.toggleAttribute('aria-current', a.hash === '#' + section);
}
scroller.addEventListener('scroll', spy, { passive: true });

// ── Little surprises ──────────────────────────────────────────────────────────
// Somebody peeks out of a different corner on every visit
{
  const spots = ['background', 'projects', 'toolkit', 'contact'];
  const peek = document.createElement('button');
  peek.type = 'button';
  peek.className = 'peek';
  peek.dataset.signal = '';
  peek.setAttribute('aria-label', 'Someone is peeking. Play the secret signal');
  $(spots[Math.floor(Math.random() * spots.length)]).append(peek);
}
// A copy hosted anywhere else says whose work it is (a courtesy sign, not a lock)
if (location.hostname && !['rvldpw.github.io', 'localhost', '127.0.0.1'].includes(location.hostname)) {
  const sign = document.createElement('a');
  sign.className = 'origin';
  sign.href = 'https://rvldpw.github.io/';
  sign.textContent = 'Original work by Rivaldi · rvldpw.github.io';
  document.body.append(sign);
}

// ── Motion, resize, start ─────────────────────────────────────────────────────
const showMotion = () => { $('motionBtn').textContent = `Motion: ${state.zooming ? 'on' : 'off'}`; };
$('motionBtn').addEventListener('click', () => {
  state.zooming = !state.zooming;
  root.classList.toggle('zoom', state.zooming);
  try { localStorage.setItem('motion', state.zooming ? 'on' : 'off'); } catch {}
  showMotion();
  update();
});

let queued = false, resizing;
addEventListener('scroll', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; update(); });
}, { passive: true });
addEventListener('resize', () => {
  if (inside) scrollTo(0, end());                  // turning the phone must not throw you back into the room
  update();
  clearTimeout(resizing);
  resizing = setTimeout(shape, 150);
});

$('curveBtn').textContent = `curve ${curve ? 'on' : 'off'} [V]`;
showMotion();
shape();
update();
spy();
if (location.hash) goTo(location.hash.slice(1));
