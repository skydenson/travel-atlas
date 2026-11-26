// Workbook change, Nov 26 2026:
//   * Nov 19 to 29 2026, France as it really ran: Lisbon (Nov 19), Paris (20), train through Grenoble to
//     Geneva (21), Chamonix (22), Annecy (23), Grenoble (24 to 25), Lyon (26), Grenoble (27), Paris (28),
//     Porto (29). Annecy and Lyon are new cities.
//   * Feb 11 to 14 2027: New York to Philadelphia by train for the Wharton Weitzman Future of Cities Forum.
//   * Jan 2027 UAE legs now say car (they already drew as car).
// Day placement follows the arrival day rule: each day belongs to the last place arrived at that day.
// Every table is checked against its previous state first, so a second run fails loudly.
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
ok(J(S.years) === J([2022, 2023, 2024, 2025, 2026, 2027]), 'years');
ok(S.countries.find(c => c.name === 'France').days[4] === 9, 'SNAPSHOT already patched');

for (const w of sum.countries) { const c = S.countries.find(x => x.name === w.name); ok(c, `country ${w.name} not in SNAPSHOT`); c.days = w.days.slice(); c.total = w.total; }
S.countries.sort((a, b) => b.total - a.total);
S.states.forEach(s => { const w = sum.states.find(x => x.name === s.name); ok(w, `state ${s.name} missing`); s.days = w.days.slice(); s.total = w.total; });
S.totalDaysAbroad = sum.totalDaysAbroad; S.totalUSDays = sum.totalUSDays;
ok(S.totalDaysAbroad === 308 && S.totalUSDays === 1607, 'totals');

// cities: the workbook Summary is the list (Annecy and Lyon are new)
const oldCity = new Map(D.CITYDATA.map(c => [c.name, c]));
ok(!oldCity.has('Annecy') && !oldCity.has('Lyon'), 'CITYDATA already patched');
D.CITYDATA = sum.cities.map(w => ({ name: w.name, days: w.days.slice(), total: w.total }));
for (const [n, c] of oldCity) if (!D.CITYDATA.some(x => x.name === n)) ok(c.total === 0, `city ${n} with days would be dropped`);
ok(D.CITYDATA.find(c => c.name === 'Annecy').total === 1 && D.CITYDATA.find(c => c.name === 'Lyon').total === 1, 'Annecy and Lyon days');
D.CITYDATA.sort((a, b) => b.total - a.total);

/* MAPDATA: every leg, all modes; routes are undirected pairs with a count */
const M = D.MAPDATA;
const CC = { Paris: [48.86, 2.35], Grenoble: [45.19, 5.72], Geneva: [46.2, 6.14], Chamonix: [45.92, 6.87], Annecy: [45.9, 6.13],
  Lyon: [45.76, 4.84], 'New York': [40.71, -74.01], Philadelphia: [39.95, -75.17] };
const legAdd = (year, mode, a, b, n = 1) => {
  // older pairs are not always stored in name order, so an existing pair is matched either way round
  const same = r => r.mode === mode && ((r.a === a && r.b === b) || (r.a === b && r.b === a));
  const old = M.routesAll.find(same); if (old) { a = old.a; b = old.b; } else [a, b] = [a, b].sort();
  const hit = list => list.find(same);
  const mk = () => ({ count: 0, mode, a, b, sLat: CC[a][0], sLng: CC[a][1], eLat: CC[b][0], eLng: CC[b][1], years: [] });
  for (const list of [M.routesAll, M.routesByYear[year] || (M.routesByYear[year] = [])]) {
    let r = hit(list); if (!r) { ok(n > 0, `route ${mode} ${a}>${b} missing`); r = mk(); list.push(r); }
    r.count += n; ok(r.count >= 0, `route ${a}>${b} below zero`);
    if (n > 0 && !r.years.includes(year)) { r.years.push(year); r.years.sort(); }
  }
  for (const list of [M.routesAll, M.routesByYear[year]]) {
    const i = list.findIndex(r => same(r) && r.count === 0); if (i >= 0) list.splice(i, 1);
  }
  const ra = M.routesAll.find(same);
  if (ra && n < 0 && !(M.routesByYear[year] || []).some(same)) ra.years = ra.years.filter(y => y !== year);
};
ok(M.routesAll.some(r => r.mode === 'train' && r.a === 'Chamonix' && r.b === 'Grenoble'), 'Chamonix train route');
legAdd(2026, 'train', 'Paris', 'Grenoble', -1);        // Nov 20 Paris > Grenoble becomes Nov 21 Paris > Geneva through Grenoble
legAdd(2026, 'bus', 'Grenoble', 'Geneva', -1);
legAdd(2026, 'train', 'Chamonix', 'Grenoble', -1);     // Nov 23 Chamonix > Grenoble becomes Chamonix > Annecy > Grenoble
legAdd(2026, 'train', 'Paris', 'Geneva');
legAdd(2026, 'bus', 'Chamonix', 'Annecy'); legAdd(2026, 'bus', 'Annecy', 'Grenoble');
legAdd(2026, 'bus', 'Grenoble', 'Lyon'); legAdd(2026, 'bus', 'Lyon', 'Grenoble');
legAdd(2027, 'train', 'New York', 'Philadelphia'); legAdd(2027, 'train', 'Philadelphia', 'New York');
// map dots: leg ends and days
const city = n => { let c = M.cities.find(x => x.name === n); if (!c) { c = { name: n, lat: CC[n][0], lng: CC[n][1], count: 0, days: 0 }; M.cities.push(c); } return c; };
ok(city('Grenoble').days === 6 && city('Grenoble').count === 4, 'MAPDATA cities already patched');
const bump = (n, count, days) => { const c = city(n); c.count += count; c.days += days; };
bump('Grenoble', 0, -3); bump('Annecy', 2, 1); bump('Lyon', 2, 1);
bump('New York', 2, -3); bump('Philadelphia', 2, 3);
M.cities.sort((a, b) => b.count - a.count);

/* months: 2026 is year 4, 2027 is year 5; months count from 0 */
ok(J(D.MONTHDAYS['4|10']) === J([['France', '🇫🇷', 9], ['Portugal', '🇵🇹', 2], ['Switzerland', '🇨🇭', 1]]), 'MONTHDAYS Nov 2026');
D.MONTHDAYS['4|10'] = [['France', '🇫🇷', 8], ['Portugal', '🇵🇹', 2], ['Switzerland', '🇨🇭', 1]];
ok(J(D.MONTHSTATES['4|10']) === J([['New York', '🗽', 20]]), 'MONTHSTATES Nov 2026');
D.MONTHSTATES['4|10'] = [['New York', '🗽', 19]];
ok(J(D.MONTHSTATES['5|1']) === J([['New York', '🗽', 28]]), 'MONTHSTATES Feb 2027');
D.MONTHSTATES['5|1'] = [['New York', '🗽', 25], ['Pennsylvania', '🔔', 3]];

/* day by day strips */
const at = (runs, iso) => { let d = Date.parse(D.DNA_START + 'T00:00:00Z'); for (let i = 0; i < runs.length; i++) { const s = new Date(d).toISOString().slice(0, 10); if (s === iso) return i; d += runs[i][1] * 864e5; } return -1; };
const dc = D.DNA_COUNTRY;
const i20 = at(dc, '2026-11-20');
ok(i20 > 0 && J(dc.slice(i20 - 1, i20 + 6).map(r => r[0])) === J(['🇺🇸', '🇵🇹', '🇫🇷', '🇨🇭', '🇫🇷', '🇵🇹', '🇺🇸']) && dc[i20 + 3][1] === 6, 'DNA_COUNTRY Nov 2026');
dc[i20 - 1][1] -= 1;                                    // New York through Nov 18
dc.splice(i20, 5, ['🇵🇹', 1], ['🇫🇷', 1], ['🇨🇭', 1], ['🇫🇷', 7], ['🇵🇹', 1]);
const ds = D.DNA_STATE;
const total = a => a.reduce((s, [, n]) => s + n, 0);
ok(J(ds[ds.length - 1]) === J(['New York', 66]) && J(ds[ds.length - 3]) === J(['New York', 10]), 'DNA_STATE tail');
ds.splice(ds.length - 1, 1, ['New York', 17], ['Pennsylvania', 3], ['New York', 46]);   // Jan 25 to Feb 10, Feb 11 to 13, Feb 14 to Mar 31
ok(total(dc) === total(ds) && total(dc) === 1916, `strip length ${total(dc)}`);

/* stays */
const cs = D.CITY_STAYS;
const a = cs.findIndex(c => c[0] === '2026-11-01' && c[2] === 'New York City'), b = cs.findIndex(c => c[0] === '2026-11-30');
ok(a >= 0 && b === a + 7 && cs[a][1] === '2026-11-19', 'CITY_STAYS Nov 2026');
cs.splice(a, b - a,
  ['2026-11-01', '2026-11-18', 'New York City', '🇺🇸'], ['2026-11-19', '2026-11-19', 'Lisbon', '🇵🇹'],
  ['2026-11-20', '2026-11-20', 'Paris', '🇫🇷'], ['2026-11-21', '2026-11-21', 'Geneva', '🇨🇭'],
  ['2026-11-22', '2026-11-22', 'Chamonix', '🇫🇷'], ['2026-11-23', '2026-11-23', 'Annecy', '🇫🇷'],
  ['2026-11-24', '2026-11-25', 'Grenoble', '🇫🇷'], ['2026-11-26', '2026-11-26', 'Lyon', '🇫🇷'],
  ['2026-11-27', '2026-11-27', 'Grenoble', '🇫🇷'], ['2026-11-28', '2026-11-28', 'Paris', '🇫🇷'],
  ['2026-11-29', '2026-11-29', 'Porto', '🇵🇹']);
const f = cs.findIndex(c => c[0] === '2027-02-01' && c[2] === 'New York City');
ok(f >= 0 && cs[f][1] === '2027-03-10', 'CITY_STAYS Feb 2027');
cs.splice(f, 1, ['2027-02-01', '2027-02-10', 'New York City', '🇺🇸'], ['2027-02-11', '2027-02-13', 'Philadelphia', '🇺🇸'],
  ['2027-02-14', '2027-03-10', 'New York City', '🇺🇸']);
const us = D.USSTAYS;
const u1 = us.findIndex(s => s.s === '2026-11-01'), u2 = us.findIndex(s => s.s === '2027-02-01');
ok(u1 >= 0 && us[u1].e === '2026-11-19' && u2 >= 0 && us[u2].e === '2027-03-10', 'USSTAYS');
us[u1].e = '2026-11-18';
us.splice(u2, 1, { s: '2027-02-01', e: '2027-02-10', st: 'New York' }, { s: '2027-02-11', e: '2027-02-13', st: 'Pennsylvania' },
  { s: '2027-02-14', e: '2027-03-10', st: 'New York' });

/* lasts (the departure day, as elsewhere) */
Object.assign(D.LASTVISIT_STATE, { Pennsylvania: '2027-02-14' });
Object.assign(D.LASTVISIT_CITY, { Annecy: '2026-11-24', Lyon: '2026-11-27', Philadelphia: '2027-02-14' });

/* trips */
const t = D.TRIPS.find(x => x.s === '2026-11-19' && x.pn === 'France');
ok(t && t.cs.find(c => c.n === 'France').d === 9, 'France trip');
t.cs.find(c => c.n === 'France').d = 8;

putAll('app/data.js', src, D, ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHDAYS', 'MONTHSTATES', 'DNA_COUNTRY', 'DNA_STATE', 'CITY_STAYS', 'USSTAYS',
  'LASTVISIT_STATE', 'LASTVISIT_CITY', 'TRIPS']);

/* ---------------- config.js ---------------- */
const C = load('app/config.js');
const c = C.ctx;
ok(!c.COORD.Annecy, 'config already patched');
Object.assign(c.COORD, { Annecy: [45.9, 6.13], Lyon: [45.76, 4.84] });
Object.assign(c.POPDATA, { Annecy: 130000, Lyon: 520000 });
Object.assign(c.CITY_FLAG, { Annecy: '🇫🇷', Lyon: '🇫🇷' });
putAll('app/config.js', C.src, c, ['COORD', 'POPDATA', 'CITY_FLAG']);

/* ---------------- index.html: the Year Overview's own leg list, first arrivals ---------------- */
const page = new URL('app/index.html', root);
let html = readFileSync(page, 'utf8');
const swap = (x, y) => { ok(html.split(x).length === 2, `index.html: not found once: ${x.slice(0, 60)}`); html = html.replace(x, y); };
swap('["2026-11-19","Lisbon","Paris","plane"],["2026-11-20","Paris","Grenoble","train"],["2026-11-22","Grenoble","Geneva","ground"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Grenoble","train"],["2026-11-28","Grenoble","Paris","train"]',
  '["2026-11-20","Lisbon","Paris","plane"],["2026-11-21","Paris","Geneva","train"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Annecy","ground"],["2026-11-24","Annecy","Grenoble","ground"],["2026-11-26","Grenoble","Lyon","ground"],["2026-11-27","Lyon","Grenoble","ground"],["2026-11-28","Grenoble","Paris","train"]');
swap('["2027-01-31","San Diego","New York","plane"]',
  '["2027-01-31","San Diego","New York","plane"],["2027-02-11","New York","Philadelphia","train"],["2027-02-14","Philadelphia","New York","train"]');
swap('"Grenoble":"2026-11-20|000439"', '"Grenoble":"2026-11-24|000439","Annecy":"2026-11-23|000440","Lyon":"2026-11-26|000441"');
writeFileSync(page, html);
console.log('patch: France Nov 19 to 29, Annecy and Lyon, Philadelphia Feb 2027 applied');
