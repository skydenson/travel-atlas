// Workbook change, Dec 8 2026: the France trip as it finally ran.
//   Nov 19 New York > Lisbon > Paris, Nov 20 train to Grenoble, Nov 22 bus through Geneva to Chamonix,
//   Nov 23 Annecy and back, Nov 26 Lyon and back, Nov 28 Paris, Nov 29 Porto > New York.
//   France is 9 days in 2026 (2 in 2025), Grenoble 4. Geneva is passed through, so no Swiss day in November.
//   The 2027 rows the workbook now leaves blank (Houston dates, Philadelphia mode) are left as shipped.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const ok = (c, m) => { if (!c) throw new Error('patch: ' + m); };
const J = JSON.stringify;
const root = new URL('../../', import.meta.url);
const sum = JSON.parse(readFileSync(new URL('data/summary.json', root), 'utf8'));
const load = f => { const src = readFileSync(new URL(f, root), 'utf8'); const ctx = {}; vm.createContext(ctx); vm.runInContext(src.replace(/^(const|let) /gm, 'var '), ctx); return { src, ctx }; };
const putAll = (file, src, ctx, names) => {
  const lines = src.split('\n');
  for (const name of names) {
    const i = lines.findIndex(l => new RegExp(`^(const|let) ${name} *=`).test(l));
    ok(i >= 0, `${name} line not found in ${file}`);
    lines[i] = `${lines[i].match(/^(const|let)/)[1]} ${name} = ${J(ctx[name])};`;
  }
  writeFileSync(new URL(file, root), lines.join('\n'));
};

/* ---------------- data.js ---------------- */
const { src, ctx: D } = load('app/data.js');
const S = D.SNAPSHOT;
const fr = S.countries.find(c => c.name === 'France');
ok(fr.days[4] === 8, 'SNAPSHOT already patched');
const wf = sum.countries.find(c => c.name === 'France'); ok(wf.days[4] === 9 && wf.days[3] === 2, 'workbook France 2025 2, 2026 9');
fr.days = wf.days.slice(); fr.total = wf.total;
S.countries.sort((a, b) => b.total - a.total);
S.totalDaysAbroad = sum.totalDaysAbroad; ok(S.totalDaysAbroad === 309 && S.totalUSDays === 1607, 'totals');
const gr = D.CITYDATA.find(c => c.name === 'Grenoble'); ok(gr.days[4] === 3, 'Grenoble');
gr.days[4] = 4; gr.total = 4; D.CITYDATA.sort((a, b) => b.total - a.total);

/* map: Paris > Geneva by train becomes Paris > Grenoble by train, then Grenoble > Geneva by bus */
const M = D.MAPDATA;
const legAdd = (year, mode, a, b, n) => {
  const same = r => r.mode === mode && ((r.a === a && r.b === b) || (r.a === b && r.b === a));
  for (const list of [M.routesAll, M.routesByYear[year]]) {
    let r = list.find(same);
    if (!r) { ok(n > 0, `route ${a}>${b} missing`); const c = n => M.cities.find(x => x.name === n);
      r = { count: 0, mode, a, b, sLat: c(a).lat, sLng: c(a).lng, eLat: c(b).lat, eLng: c(b).lng, years: [year] }; list.push(r); }
    r.count += n;
    const i = list.findIndex(x => same(x) && x.count === 0); if (i >= 0) list.splice(i, 1);
  }
};
legAdd(2026, 'train', 'Geneva', 'Paris', -1);
legAdd(2026, 'train', 'Paris', 'Grenoble', 1);
legAdd(2026, 'bus', 'Grenoble', 'Geneva', 1);
const city = n => M.cities.find(x => x.name === n);
ok(city('Grenoble').days === 3 && city('Geneva').days === 1, 'MAPDATA cities already patched');
city('Grenoble').days += 1; city('Grenoble').count += 2; city('Geneva').days -= 1;
M.cities.sort((a, b) => b.count - a.count);

/* Nov 2026 month: Geneva is now only passed through on the bus to Chamonix */
ok(J(D.MONTHDAYS['4|10']) === J([['France', '🇫🇷', 8], ['Portugal', '🇵🇹', 2], ['Switzerland', '🇨🇭', 1]]), 'MONTHDAYS Nov 2026');
D.MONTHDAYS['4|10'] = [['France', '🇫🇷', 9], ['Portugal', '🇵🇹', 2]];

/* day strip: Lisbon 19, France 20 to 28, Porto 29 */
const at = (runs, iso) => { let d = Date.parse(D.DNA_START + 'T00:00:00Z'); for (let i = 0; i < runs.length; i++) { const s = new Date(d).toISOString().slice(0, 10); if (s === iso) return i; d += runs[i][1] * 864e5; } return -1; };
const dc = D.DNA_COUNTRY, i = at(dc, '2026-11-20');
ok(i > 0 && J(dc.slice(i, i + 4)) === J([['🇫🇷', 1], ['🇨🇭', 1], ['🇫🇷', 7], ['🇵🇹', 1]]), 'DNA_COUNTRY Nov 2026');
dc.splice(i, 3, ['🇫🇷', 9]);

/* stays: Nov 21 is Grenoble (arrived the evening of the 20th), not Geneva */
const cs = D.CITY_STAYS, g = cs.findIndex(c => c[0] === '2026-11-21');
ok(g >= 0 && cs[g][2] === 'Geneva', 'CITY_STAYS Nov 21');
cs[g] = ['2026-11-21', '2026-11-21', 'Grenoble', '🇫🇷'];

Object.assign(D.LASTVISIT_CITY, { Annecy: '2026-11-23', Lyon: '2026-11-26' });
const t = D.TRIPS.find(x => x.s === '2026-11-19' && x.pn === 'France');
ok(t && t.cs.length === 3, 'France trip');
t.cs = [{ f: '🇫🇷', n: 'France', d: 9 }, { f: '🇵🇹', n: 'Portugal', d: 2 }];

putAll('app/data.js', src, D, ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHDAYS', 'DNA_COUNTRY', 'CITY_STAYS', 'LASTVISIT_CITY', 'TRIPS']);

/* ---------------- index.html: Year Overview leg list and first arrivals ---------------- */
const page = new URL('app/index.html', root);
let html = readFileSync(page, 'utf8');
const swap = (x, y) => { ok(html.split(x).length === 2, `index.html: not found once: ${x.slice(0, 60)}`); html = html.replace(x, y); };
swap('["2026-11-20","Lisbon","Paris","plane"],["2026-11-21","Paris","Geneva","train"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Annecy","ground"],["2026-11-24","Annecy","Grenoble","ground"],["2026-11-26","Grenoble","Lyon","ground"],["2026-11-27","Lyon","Grenoble","ground"]',
  '["2026-11-19","Lisbon","Paris","plane"],["2026-11-20","Paris","Grenoble","train"],["2026-11-22","Grenoble","Geneva","ground"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Annecy","ground"],["2026-11-23","Annecy","Grenoble","ground"],["2026-11-26","Grenoble","Lyon","ground"],["2026-11-26","Lyon","Grenoble","ground"]');
swap('"Grenoble":"2026-11-24|000439"', '"Grenoble":"2026-11-20|000439"');
writeFileSync(page, html);
console.log('patch: France Nov 2026 as logged Dec 8 (France 9 days, Grenoble 4) applied');
