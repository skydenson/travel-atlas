// Travel_Log.xlsx -> data/log.json + data/summary.json + data/report.md
//
//   node pipeline/parse.mjs data/Travel_Log.xlsx            write outputs
//   node pipeline/parse.mjs data/Travel_Log.xlsx --check    also exit 1 on any error
//
// Columns and tables are found by their header text, never by position, so adding a year
// column or renaming "Layover(s)" to "Layover" does not shift anything. Anything the parser
// cannot place is reported by sheet and row instead of being guessed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--')) || join(root, 'data', 'Travel_Log.xlsx');
const CHECK = args.includes('--check');
const RULES = JSON.parse(readFileSync(join(root, 'pipeline', 'rules.json'), 'utf8'));

const errors = [], warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const wb = XLSX.read(readFileSync(file), { type: 'buffer' });
const grid = name => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true });

/* ---------- shared helpers ---------- */
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu;
const stripEmoji = s => String(s ?? '').replace(EMOJI, '').replace(/\s+/g, ' ').trim();
const flagOf = s => (String(s ?? '').match(/\p{Regional_Indicator}{2}/u) || [''])[0];
const num = v => (typeof v === 'number' ? v : (v == null || v === '' ? 0 : (isNaN(+v) ? NaN : +v)));
const pad = n => String(n).padStart(2, '0');

/* Excel stores dates as a serial day count from 1899-12-30. Text dates come as m/d/yyyy. */
function toISO(v) {
  if (typeof v === 'number' && isFinite(v)) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const m = String(v ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, mo, da, yr] = m.map(Number);
  const d = new Date(Date.UTC(yr, mo - 1, da));
  if (d.getUTCMonth() !== mo - 1) return null;            // 2/30 and the like
  return `${yr}-${pad(mo)}-${pad(da)}`;
}

/* ---------- the column contract ---------- */
const COLUMNS = {                       // canonical name -> accepted header spellings
  date: ['Date'], mode: ['Mode'], dep: ['Departure'], via: ['Layover(s)', 'Layover', 'Layovers'],
  arr: ['Arrival'], flag: ['Flag'], notes: ['Notes'], provider: ['Provider'],
};
const REQUIRED = ['date', 'mode', 'dep', 'arr', 'flag'];

const MODES = [                          // first match wins; Ferry/Car is a ferry crossing
  [/ferry/i, 'ferry'], [/cruise/i, 'cruise'], [/plane|flight/i, 'plane'], [/train|rail/i, 'train'],
  [/motorbike|motorcycle|scooter/i, 'motorbike'], [/bus|coach/i, 'bus'], [/car|drive|taxi/i, 'car'],
];
const modeOf = s => (MODES.find(([re]) => re.test(String(s))) || [null, null])[1];

/* ---------- year sheets -> legs ---------- */
const yearSheets = wb.SheetNames.filter(n => /^\d{4}$/.test(n)).sort();
if (!yearSheets.length) err('workbook', 'no year sheets (named like 2026) found');
const legs = [];
const sections = [];
for (const name of yearSheets) {
  const g = grid(name);
  const hi = g.findIndex(r => r && r.some(c => c === 'Mode') && r.some(c => c === 'Arrival'));
  if (hi < 0) { err(name, 'header row with "Mode" and "Arrival" not found'); continue; }
  const hdr = g[hi].map(c => String(c ?? '').trim());
  const col = {};
  for (const [key, names] of Object.entries(COLUMNS)) col[key] = hdr.findIndex(h => names.includes(h));
  for (const k of REQUIRED) if (col[k] < 0) err(name, `required column "${COLUMNS[k][0]}" missing (headers: ${hdr.filter(Boolean).join(', ')})`);
  if (REQUIRED.some(k => col[k] < 0)) continue;
  const unknown = hdr.slice(col.date).filter(h => h && !Object.values(COLUMNS).flat().includes(h));
  if (unknown.length) warn(name, `unrecognised column(s) ignored: ${unknown.join(', ')}`);

  let section = null;
  for (let i = hi + 1; i < g.length; i++) {
    const r = g[i] || [];
    const raw = k => r[col[k]];
    const at = `${name} row ${i + 1}`;
    const dateCell = raw('date'), modeCell = raw('mode'), dep = stripText(raw('dep')), arr = stripText(raw('arr'));
    if (dateCell == null && modeCell == null && !dep && !arr) continue;          // blank row
    if (modeCell == null && !dep && !arr && typeof dateCell === 'string' && EMOJI.test(dateCell)) {
      EMOJI.lastIndex = 0;
      section = stripEmoji(dateCell); sections.push({ year: +name, row: i + 1, name: section }); continue;   // 🌏 ASIA style divider
    }
    EMOJI.lastIndex = 0;
    const date = toISO(dateCell);
    const mode = modeOf(modeCell);
    if (!date) err(at, `date "${dateCell ?? ''}" is not a full date (m/d/yyyy)`);
    else if (date.slice(0, 4) !== name && !(date.slice(0, 4) === String(+name + 1) && date.slice(5, 7) === '01'))
      warn(at, `date ${date} sits on the ${name} sheet`);
    if (!mode) err(at, `mode "${modeCell ?? ''}" not recognised`);
    if (!dep) err(at, 'departure is empty');
    if (!arr) err(at, 'arrival is empty');
    const flag = flagOf(raw('flag'));
    if (!flag && arr !== RULES.seaArrival) warn(at, `no flag in "${raw('flag') ?? ''}"`);
    legs.push({
      date, mode, dep, via: stripText(raw('via')) || null, arr, flag,
      notes: stripText(raw('notes')) || null, provider: col.provider >= 0 ? stripText(raw('provider')) || null : null,
      sheet: +name, row: i + 1, section,
    });
  }
}
function stripText(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }

// chronological order is what every day count depends on
for (let i = 1; i < legs.length; i++) {
  const a = legs[i - 1], b = legs[i];
  if (a.date && b.date && b.date < a.date && a.sheet === b.sheet)
    err(`${b.sheet} row ${b.row}`, `date ${b.date} comes before the row above (${a.date}, row ${a.row})`);
}
// a leg should leave from where the previous one arrived; mismatches are worth a look, not fatal
for (let i = 1; i < legs.length; i++) {
  const a = legs[i - 1], b = legs[i];
  if (!a.arr || !b.dep) continue;
  const norm = s => { s = s.trim(); s = RULES.places[s] || RULES.countsAs[s] || s; return s.toLowerCase().replace(/[^a-z]/g, ''); };
  const arrParts = a.arr.split('/').map(norm), dep = norm(b.dep);
  if (a.arr === RULES.seaArrival) continue;
  if (!arrParts.some(p => p && (dep.includes(p) || p.includes(dep))))
    warn(`${b.sheet} row ${b.row}`, `leaves from "${b.dep}" but the previous leg arrived in "${a.arr}"`);
}

/* ---------- Summary tables ---------- */
const S = wb.SheetNames.includes('Summary') ? grid('Summary') : (err('workbook', 'Summary sheet missing'), []);
function table(test, label) {
  const hi = S.findIndex(r => r && test(r.map(c => String(c ?? '').trim())));
  if (hi < 0) { err('Summary', `${label} table not found`); return null; }
  const hdr = S[hi].map(c => String(c ?? '').trim());
  const years = hdr.map((h, i) => [h, i]).filter(([h]) => /^\d{4}(\.0)?$/.test(h)).map(([h, i]) => ({ y: parseInt(h, 10), i }));
  const rows = [];
  for (let i = hi + 1; i < S.length; i++) {
    const r = S[i] || [];
    if (String(r[0] ?? '').toUpperCase().includes('TOTAL') || r[1] == null || r[1] === '') break;
    rows.push({ r, at: `Summary row ${i + 1}` });
  }
  const totals = [];
  for (let i = hi + 1 + rows.length; i < S.length && totals.length < 2; i++) {
    const r = S[i] || []; if (String(r[0] ?? '').toUpperCase().includes('TOTAL')) totals.push(r); else if (totals.length) break;
  }
  return { hdr, years, rows, totals, col: name => hdr.indexOf(name) };
}
const daysOf = (t, r, at) => t.years.map(({ y, i }) => {
  const v = num(r[i]); if (isNaN(v)) { err(at, `day count for ${y} is not a number (${r[i]})`); return 0; } return v;
});

const tC = table(h => h.includes('Country'), 'Countries');
const tS = table(h => h.includes('State'), 'US States');
const tY = table(h => h.includes('City') && h.includes('Nation'), 'Cities');
const tM = table(h => h.includes('Month') && h.includes('Rank'), 'Flights per month');
const years = tC ? tC.years.map(x => x.y) : [];
for (const t of [tS, tY]) if (t && t.years.map(x => x.y).join() !== years.join())
  err('Summary', `year columns differ between tables (${t.years.map(x => x.y).join(',')} vs ${years.join(',')})`);
if (years.join() !== yearSheets.join()) err('workbook', `Summary years ${years.join(',')} do not match year sheets ${yearSheets.join(',')}`);

const countries = [], states = [], cities = [];
let sea = years.map(() => 0);
if (tC) {
  const cRegion = tC.col('Continent');
  if (cRegion < 0) err('Summary', 'Countries table has no "Continent" column');
  for (const { r, at } of tC.rows) {
    const name = stripEmoji(r[1]); if (!name) continue;
    const days = daysOf(tC, r, at);
    if (/^oversea/i.test(name)) { sea = days; continue; }
    const flag = flagOf(r[1]);
    if (!flag) warn(at, `country "${name}" has no flag emoji`);
    countries.push({ name, flag, region: cRegion >= 0 ? stripEmoji(r[cRegion]) : '', days, total: days.reduce((a, b) => a + b, 0) });
  }
}
if (tS) for (const { r, at } of tS.rows) {
  const name = stripEmoji(r[1]); if (!name) continue;
  const days = daysOf(tS, r, at);
  states.push({ name, days, total: days.reduce((a, b) => a + b, 0) });
}
if (tY) {
  const cNation = tY.col('Nation'), cRegion = tY.col('Region');
  for (const { r, at } of tY.rows) {
    const name = stripText(r[1]); if (!name || /^oversea/i.test(String(r[cNation]))) continue;
    const days = daysOf(tY, r, at);
    cities.push({ name, nation: stripEmoji(r[cNation]), flag: flagOf(r[cNation]), region: cRegion >= 0 ? stripEmoji(r[cRegion]) : '', days, total: days.reduce((a, b) => a + b, 0) });
  }
  cities.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/* ---------- cross checks ---------- */
const sumBy = (arr, k) => years.map((_, i) => arr.reduce((a, x) => a + x.days[i], 0));
const abroad = sumBy(countries, 'days').map((v, i) => v + sea[i]);
const home = sumBy(states, 'days');
const lastDate = legs.map(l => l.date).filter(Boolean).sort().pop();
years.forEach((y, i) => {
  const t = abroad[i] + home[i];
  // the log's last year is counted to the end of the month its last leg falls in
  const last = y === +lastDate?.slice(0, 4) ? new Date(Date.UTC(y, +lastDate.slice(5, 7), 0)) : null;
  const end = last ? last.toISOString().slice(0, 10) : `${y}-12-31`;
  const len = Math.round((Date.parse(end) - Date.parse(`${y}-01-01`)) / 864e5) + 1;
  const full = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 864e5;
  if (t !== full && t !== len)
    warn('Summary', `${y}: countries + sea + states = ${t} days, expected ${len} (${y}-01-01 to ${end})`);
});
if (tC && tC.totals[0]) years.forEach((y, i) => {
  const v = num(tC.totals[0][tC.years[i].i]);
  if (v !== abroad[i]) warn('Summary', `${y}: TOTAL DAYS ABROAD says ${v}, rows add up to ${abroad[i]}`);
});
// trips by mode: the log versus the Summary's Transport table
const modeRows = S.findIndex(r => r && String(r[0] ?? '').includes('Transport Breakdown'));
if (modeRows >= 0 && tC) {
  for (let i = modeRows + 1; i < S.length; i++) {
    const r = S[i] || []; if (String(r[0] ?? '').toUpperCase().includes('TOTAL')) break;
    const m = modeOf(r[1]); if (!m) continue;
    years.forEach((y, k) => {
      const want = num(r[tC.years[k].i]);
      const got = legs.filter(l => l.mode === m && l.sheet === y).length;
      if (want !== got) warn('Summary', `${y} ${m}: Transport table says ${want}, the log has ${got} legs`);
    });
  }
}

/* ---------- write ---------- */
const outDir = join(root, 'data');
mkdirSync(outDir, { recursive: true });
const summary = {
  source: { file: file.split('/').pop(), modified: wb.Props?.ModifiedDate ? new Date(wb.Props.ModifiedDate).toISOString() : null },
  years, countries, states, cities, sea,
  totalDaysAbroad: abroad.reduce((a, b) => a + b, 0), totalUSDays: home.reduce((a, b) => a + b, 0),
};
writeFileSync(join(outDir, 'log.json'), JSON.stringify({ firstDate: legs.map(l => l.date).filter(Boolean).sort()[0], lastDate, legs, sections }, null, 1));
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 1));

const modesCount = legs.reduce((m, l) => (m[l.mode] = (m[l.mode] || 0) + 1, m), {});
const report = [
  `# Travel_Log.xlsx check`,
  ``,
  `* Source: ${summary.source.file}${summary.source.modified ? `, saved ${summary.source.modified}` : ''}`,
  `* Year sheets: ${yearSheets.join(', ')}`,
  `* Legs: ${legs.length} (${Object.entries(modesCount).map(([k, v]) => `${k} ${v}`).join(', ')}), ${legs[0]?.date} to ${lastDate}`,
  `* Countries ${countries.length}, states ${states.length}, cities ${cities.length}; days abroad ${summary.totalDaysAbroad} (sea ${sea.reduce((a, b) => a + b, 0)}), US days ${summary.totalUSDays}`,
  ``,
  `## Errors (${errors.length})`, ...(errors.length ? errors.map(e => `* ${e}`) : ['None.']),
  ``,
  `## Warnings (${warnings.length})`, ...(warnings.length ? warnings.map(e => `* ${e}`) : ['None.']),
  ``,
].join('\n');
writeFileSync(join(outDir, 'report.md'), report);
console.log(report.split('\n').slice(0, 7).join('\n'));
console.log(`errors ${errors.length}, warnings ${warnings.length}  (full list: data/report.md)`);
if (CHECK && errors.length) process.exit(1);
