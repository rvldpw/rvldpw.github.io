// SQL over the dataset, run in the visitor's own browser: DuckDB-WASM over the public
// parquet files on Hugging Face. There is no server of ours and no token.
const DATASET = 'rvlpw/milb-game-logs';
const BASE = `https://huggingface.co/datasets/${DATASET}/resolve/main/`;
const TREE = `https://huggingface.co/api/datasets/${DATASET}/tree/main/`;
const ENGINE = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.32.0/+esm';
const LOGS = ['batting', 'pitching', 'fielding'];
const MAX_ROWS = 500;
const $ = id => document.getElementById(id);
const box = $('db');

const EXAMPLES = [
  ['Teams', `SELECT team_name, team_level, league_name
FROM teams
ORDER BY team_name;`],
  ['Home run leaders', `SELECT player_full_name, team_name,
       SUM(batting_HR) AS hr, SUM(batting_PA) AS pa
FROM batting
WHERE game_type = 'R'
GROUP BY ALL
ORDER BY hr DESC, pa
LIMIT 15;`],
  ['Strikeout pitchers', `SELECT player_full_name, team_name,
       SUM(pitching_SO) AS so, ROUND(SUM(pitching_outs) / 3, 1) AS innings
FROM pitching
WHERE game_type = 'R'
GROUP BY ALL
ORDER BY so DESC
LIMIT 15;`],
  ['Runs by team', `SELECT team_name, COUNT(DISTINCT game_date) AS game_days, SUM(batting_R) AS runs
FROM batting
WHERE game_type = 'R'
GROUP BY team_name
ORDER BY runs DESC;`],
  ['Fielding', `SELECT team_name, SUM(fielding_E) AS errors, SUM(fielding_TC) AS chances,
       ROUND(1 - SUM(fielding_E) / NULLIF(SUM(fielding_TC), 0), 3) AS fielding_pct
FROM fielding
WHERE game_type = 'R'
GROUP BY team_name
ORDER BY fielding_pct DESC;`],
  ['Fastest pitches (slow)', `SELECT pitcher_name, pitcher_team_name, pitch_type, MAX(start_speed) AS top_speed
FROM pitches
WHERE game_type = 'R'
GROUP BY ALL
ORDER BY top_speed DESC NULLS LAST
LIMIT 10;`]
];

const quote = value => `'${String(value).replaceAll("'", "''")}'`;

let catalog = null, connecting = null, duck = null, picked = '', busy = false, pitchFiles = [];
const loaded = new Set();

function status(text, failed = false) {
  $('dbStatus').textContent = text;
  $('dbStatus').classList.toggle('failed', failed);
}
async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${new URL(url).host}`);
  return response.json();
}

function engine() {
  connecting ??= (async () => {
    status('Loading DuckDB. The first time takes a few seconds…');
    const duckdb = await import(ENGINE);
    const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
    const workerUrl = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }));
    const database = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(workerUrl));
    await database.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(workerUrl);
    await database.open({ query: { castBigIntToDouble: true, castDecimalToDouble: true } });
    duck = database;
    return database.connect();
  })().catch(error => { connecting = null; throw error; });
  return connecting;
}

const season = () => Number($('dbSeason').value);
const league = () => Number($('dbLeague').value);
const teams = () => catalog.filter(t => t.season === season() && t.league_id === league());

function options(select, pairs, wanted) {
  select.replaceChildren(...pairs.map(([value, label]) => new Option(label, value)));
  select.value = pairs.some(([value]) => String(value) === String(wanted)) ? wanted : pairs[0]?.[0];
}
function fillLeagues() {
  const found = new Map(catalog.filter(t => t.season === season()).map(t => [t.league_id, `${t.league_name} (${t.team_level})`]));
  options($('dbLeague'), [...found].sort((a, b) => a[1].localeCompare(b[1])), $('dbLeague').value || 117);
}
async function loadCatalog() {
  if (catalog) return;
  status('Reading the dataset catalog…');
  catalog = Object.values(await json(BASE + 'catalog.json'));
  options($('dbSeason'), [...new Set(catalog.map(t => t.season))].sort((a, b) => b - a).map(y => [y, y]));
  fillLeagues();
}

// Fetching the files side by side is far quicker than letting DuckDB ask Hugging Face for them
// one after another (it cannot read these addresses in pieces, so it would fetch every byte anyway)
const download = (paths, done = () => {}) => Promise.all(paths.map(async path => {
  const response = await fetch(BASE + path);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${path}`);
  const name = path.replaceAll('/', '-');
  await duck.registerFileBuffer(name, new Uint8Array(await response.arrayBuffer()));
  done();
  return name;
}));

// Make only the tables this query names, from the files of the chosen season and league
async function prepare(connection, sql) {
  const key = `${season()}/${league()}`;
  if (key !== picked) {
    for (const name of LOGS) await connection.query(`DROP TABLE IF EXISTS ${name}`);
    await connection.query('DROP VIEW IF EXISTS pitches');
    for (const file of pitchFiles.splice(0)) await duck.dropFile(file);
    const rows = teams().map(t => `(${t.season}, ${t.league_id}, ${quote(t.league_name)}, ${t.team_id}, ${quote(t.team_name)}, ${quote(t.team_level)})`);
    await connection.query(`CREATE OR REPLACE TABLE teams AS SELECT * FROM (VALUES ${rows.join(', ')}) t(season, league_id, league_name, team_id, team_name, team_level)`);
    loaded.clear();
    picked = key;
  }
  for (const name of LOGS) {
    if (loaded.has(name) || !new RegExp(`\\b${name}\\b`, 'i').test(sql)) continue;
    status(`Downloading ${teams().length} ${name} files from Hugging Face…`);
    const files = await download(teams().map(t => t[name]));
    await connection.query(`CREATE OR REPLACE TABLE ${name} AS SELECT * FROM read_parquet([${files.map(quote).join(', ')}], union_by_name = true)`);
    for (const file of files) await duck.dropFile(file);
    loaded.add(name);
  }
  if (!loaded.has('pitches') && /\bpitches\b/i.test(sql)) {
    status('Finding the monthly pitch files…');
    const found = (await json(`${TREE}pitches/season-${season()}/league-${league()}`)).filter(f => f.path.endsWith('.parquet'));
    if (!found.length) throw new Error('There are no pitch files for this season and league.');
    const size = Math.round(found.reduce((sum, f) => sum + f.size, 0) / 1e6);
    let done = 0;
    const tell = () => status(`Downloading ${size} MB of pitch files, ${done} of ${found.length} done…`);
    tell();
    pitchFiles = await download(found.map(f => f.path), () => { done++; tell(); });
    await connection.query(`CREATE OR REPLACE VIEW pitches AS SELECT * FROM read_parquet([${pitchFiles.map(quote).join(', ')}], union_by_name = true)`);
    loaded.add('pitches');
  }
}

function format(value, type) {
  if (value === null || value === undefined) return '∅';
  if (/^(Date|Timestamp)/.test(type)) return new Date(Number(value)).toISOString().slice(0, type.startsWith('Date') ? 10 : 19).replace('T', ' ');
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
  return String(value);
}
console.assert(format(null, 'Utf8') === '∅' && format(2.50001, 'Float64') === '2.5' && format(0, 'Date32<DAY>') === '1970-01-01', 'format() is broken');

function show(table) {
  const fields = table.schema.fields, columns = fields.map((_, i) => table.getChildAt(i));
  const cell = (tag, text, className) => {
    const element = document.createElement(tag);
    element.textContent = text;                                 // always text: the data is never read as markup
    if (className) element.className = className;
    return element;
  };
  const head = document.createElement('tr');
  head.append(...fields.map(f => cell('th', f.name)));
  const body = document.createDocumentFragment();
  for (let r = 0; r < Math.min(table.numRows, MAX_ROWS); r++) {
    const row = document.createElement('tr');
    row.append(...columns.map((column, i) => {
      const value = column.get(r);
      return cell('td', format(value, String(fields[i].type)), typeof value === 'number' ? 'num' : '');
    }));
    body.append(row);
  }
  $('dbHead').replaceChildren(head);
  $('dbBody').replaceChildren(body);
}

async function run() {
  const sql = $('dbSql').value.trim();
  if (!sql || busy) return;
  busy = true;
  $('dbRun').disabled = true;
  try {
    await loadCatalog();
    const connection = await engine();
    await prepare(connection, sql);
    status('Running…');
    const started = performance.now();
    const table = await connection.query(sql);
    show(table);
    const count = `${table.numRows.toLocaleString('en-US')} row${table.numRows === 1 ? '' : 's'} in ${((performance.now() - started) / 1000).toFixed(2)} s`;
    status(table.numRows > MAX_ROWS ? `${count}, showing the first ${MAX_ROWS}` : count);
  } catch (error) {
    status(String(error.message || error).split('\n').slice(0, 3).join(' '), true);
  } finally {
    busy = false;
    $('dbRun').disabled = false;
  }
}

function use(sql) {
  $('dbSql').value = sql;
  run();
}
$('dbExamples').replaceChildren(...EXAMPLES.map(([name, sql]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.addEventListener('click', () => use(sql));
  return button;
}));
$('dbTables').addEventListener('click', e => {
  const table = e.target.closest('[data-table]')?.dataset.table;
  if (table) use(`SELECT *\nFROM ${table}\nLIMIT 20;`);
});
$('dbRun').addEventListener('click', run);
$('dbSql').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
});
$('dbSeason').addEventListener('change', () => { fillLeagues(); run(); });
$('dbLeague').addEventListener('change', run);

export function open() {
  if (!box.open) box.showModal();
  if ($('dbSql').value) return;
  use(EXAMPLES[0][1]);
}
