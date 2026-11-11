// Golden test: compare what the pipeline reads from the workbook with the data the atlas
// currently ships (app/data.js). Every difference is listed by name, so a change is either
// new travel in the workbook or a pipeline bug, never a silent drift.
//   node pipeline/compare.mjs          prints data/compare.md
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { walkDays, rle } from './days.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shipped = (() => {
  const ctx = {}; vm.createContext(ctx);
  const names = ['SNAPSHOT', 'CITYDATA', 'YEARS', 'DNA_START', 'DNA_COUNTRY'];
  vm.runInContext(readFileSync(join(root, 'app', 'data.js'), 'utf8') + `\n;globalThis.__out={${names.join(',')}};`, ctx);
  return ctx.__out;
})();
const now = JSON.parse(readFileSync(join(root, 'data', 'summary.json'), 'utf8'));

const lines = [];
const out = s => lines.push(s);
const yrs = now.years;
const byYear = (a, y) => { const i = shipped.YEARS.indexOf(y); return i < 0 ? 0 : a[i] || 0; };
const fmt = d => yrs.map((y, i) => `${String(y).slice(2)}:${d[i]}`).join(' ');

if (shipped.YEARS.join() !== yrs.join()) out(`* Years: atlas ${shipped.YEARS.join(',')} → workbook ${yrs.join(',')}`);

function diff(label, oldList, newList, key = 'name') {
  const o = new Map(oldList.map(x => [x[key], x])), n = new Map(newList.map(x => [x[key], x]));
  const rows = [];
  for (const [k, x] of n) {
    const nd = x.days, od = o.has(k) ? yrs.map(y => byYear(o.get(k).days, y)) : null;
    if (!od) rows.push(`* **new** ${k}: ${fmt(nd)}`);
    else if (od.join() !== nd.join()) rows.push(`* ${k}: ${yrs.map((y, i) => od[i] === nd[i] ? null : `${y} ${od[i]}→${nd[i]}`).filter(Boolean).join(', ')}`);
  }
  for (const k of o.keys()) if (!n.has(k)) rows.push(`* **gone** ${k}`);
  out(`\n## ${label} (${rows.length} changed)`); rows.length ? rows.forEach(out) : out('No change.');
}
diff('Countries', shipped.SNAPSHOT.countries, now.countries);
diff('US states', shipped.SNAPSHOT.states, now.states);
diff('Cities', shipped.CITYDATA, now.cities);
const oldSea = yrs.map(y => byYear(shipped.SNAPSHOT.sea || [], y));
if (oldSea.join() !== now.sea.join()) out(`\n## Days at sea\n* ${fmt(oldSea)} → ${fmt(now.sea)}`);
// day by day country: the walk over the log versus the shipped DNA_COUNTRY
{
  const log = JSON.parse(readFileSync(join(root, 'data', 'log.json'), 'utf8'));
  const gold = shipped.DNA_COUNTRY.flatMap(([f, n]) => Array(n).fill(f));
  const end = new Date(Date.parse(shipped.DNA_START + 'T00:00:00Z') + (gold.length - 1) * 864e5).toISOString().slice(0, 10);
  const w = walkDays(log.legs, { start: shipped.DNA_START, end });
  writeFileSync(join(root, 'data', 'days.json'), JSON.stringify({ start: w.start, country: rle(w.days) }));
  const bad = gold.map((g, i) => g === w.days[i] ? null : `* ${w.iso(i)}: atlas ${g}, log walk ${w.days[i]}`).filter(Boolean);
  out(`\n## Day by day country, ${shipped.DNA_START} to ${end} (${gold.length - bad.length} of ${gold.length} days agree)`);
  bad.length ? bad.forEach(out) : out('Every day agrees.');
}
out(`\n## Totals\n* Days abroad ${shipped.SNAPSHOT.totalDaysAbroad} → ${now.totalDaysAbroad}\n* US days ${shipped.SNAPSHOT.totalUSDays} → ${now.totalUSDays}`);

const md = `# Workbook vs shipped atlas\n` + lines.join('\n') + '\n';
writeFileSync(join(root, 'data', 'compare.md'), md);
console.log(md);
