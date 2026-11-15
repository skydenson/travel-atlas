// Workbook change, Nov 15 2026:
//   * Nov 22 2026: Grenoble -> Geneva -> Chamonix by bus, Nov 23 Chamonix -> Grenoble by train
//     (was a Geneva day trip by train). Nov 22 stays Switzerland, Nov 23 becomes Chamonix.
//   * Jan 20 to Mar 21 2027: Houston, San Diego and Rosarito, then Ethiopia and South Africa.
// Day placement follows the workbook's Summary counts exactly:
//   NYC Jan 10-19, Houston Jan 20-24, NYC Jan 25-26, Rosarito Jan 27-31, NYC Feb 1-Mar 10,
//   Addis Ababa Mar 11-13, Cape Town Mar 14-20, Addis Ababa Mar 21, NYC Mar 22-31.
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
const Y27 = 5;

/* ---------------- data.js ---------------- */
const { src, ctx: D } = load('app/data.js');
const S = D.SNAPSHOT;
ok(J(S.years) === J([2022, 2023, 2024, 2025, 2026, 2027]), 'years');
ok(!S.countries.some(c => c.name === 'Ethiopia') && S.totalDaysAbroad === 293, 'SNAPSHOT already patched');

// countries: days from the workbook Summary, new countries added, sorted by total days as before
const NEWC = {
  Ethiopia: { flag: '🇪🇹', poly: 'Ethiopia', lat: 9.1, lng: 40.5, region: 'Africa' },
  'South Africa': { flag: '🇿🇦', poly: 'South Africa', lat: -30.6, lng: 22.9, region: 'Africa' },
};
for (const w of sum.countries) {
  let c = S.countries.find(x => x.name === w.name);
  if (!c) { ok(NEWC[w.name], `unexpected new country ${w.name}`); c = { name: w.name, ...NEWC[w.name] }; S.countries.push(c); }
  c.days = w.days.slice(); c.total = w.total;
}
S.countries.sort((a, b) => b.total - a.total);   // stable: ties keep their old order
S.states.forEach(s => { const w = sum.states.find(x => x.name === s.name); ok(w, `state ${s.name} missing from workbook`); s.days = w.days.slice(); s.total = w.total; });
ok(J(S.sea) === J(sum.sea), 'sea days changed unexpectedly');
S.totalDaysAbroad = sum.totalDaysAbroad; S.totalUSDays = sum.totalUSDays;
ok(S.totalDaysAbroad === 309 && S.totalUSDays === 1607, 'totals');

// flights (SNAPSHOT.routes is planes only, airport coordinates)
const AP = { 'New York': [40.78, -73.87], Houston: [29.65, -95.28], 'San Diego': [32.72, -117.16], 'Addis Ababa': [8.98, 38.8], 'Cape Town': [-33.97, 18.6] };
const fl = (a, b) => ({ y: 2027, a, b, sLat: AP[a][0], sLng: AP[a][1], eLat: AP[b][0], eLng: AP[b][1] });
const NEWFL = [['New York', 'Houston'], ['Houston', 'New York'], ['New York', 'San Diego'], ['San Diego', 'New York'],
  ['New York', 'Addis Ababa'], ['Addis Ababa', 'Cape Town'], ['Cape Town', 'Addis Ababa'], ['Addis Ababa', 'New York']];
ok(S.routes.filter(r => r.y === 2027).length === 1, 'SNAPSHOT 2027 flights');
S.routes.push(...NEWFL.map(([a, b]) => fl(a, b)));

// cities: workbook Summary is the list (Jersey City, 0 days, is gone; Chamonix, Addis Ababa, Cape Town are new)
const oldCity = new Map(D.CITYDATA.map(c => [c.name, c]));
ok(oldCity.has('Jersey City') && !oldCity.has('Chamonix'), 'CITYDATA already patched');
D.CITYDATA = sum.cities.map(w => ({ name: w.name, days: w.days.slice(), total: w.total }));
for (const [n, c] of oldCity) if (!D.CITYDATA.some(x => x.name === n)) ok(c.total === 0, `city ${n} with days would be dropped`);
D.CITYDATA.sort((a, b) => b.total - a.total);

/* MAPDATA: every leg, all modes */
const M = D.MAPDATA;
const CC = { 'New York': [40.71, -74.01], Houston: [29.76, -95.37], 'San Diego': [32.72, -117.16], Rosarito: [32.36, -117.03],
  'Addis Ababa': [9.03, 38.74], 'Cape Town': [-33.92, 18.42], Geneva: [46.2, 6.14], Grenoble: [45.19, 5.72], Chamonix: [45.92, 6.87] };
// MAPDATA routes are undirected: each pair is stored once, names in alphabetical order, with a count
const legAdd = (year, mode, a, b, n = 1) => {
  [a, b] = [a, b].sort();
  const hit = list => list.find(r => r.mode === mode && r.a === a && r.b === b);
  const mk = () => ({ count: 0, mode, a, b, sLat: CC[a][0], sLng: CC[a][1], eLat: CC[b][0], eLng: CC[b][1], years: [] });
  for (const list of [M.routesAll, M.routesByYear[year] || (M.routesByYear[year] = [])]) {
    let r = hit(list); if (!r) { r = mk(); list.push(r); }
    r.count += n; ok(r.count >= 0, `route ${a}>${b} below zero`);
    if (n > 0 && !r.years.includes(year)) { r.years.push(year); r.years.sort(); }
  }
  for (const list of [M.routesAll, M.routesByYear[year]]) {
    const i = list.findIndex(r => r.mode === mode && r.a === a && r.b === b && r.count === 0); if (i >= 0) list.splice(i, 1);
  }
  const ra = M.routesAll.find(r => r.mode === mode && r.a === a && r.b === b);
  if (ra && n < 0 && !(M.routesByYear[year] || []).some(r => r.mode === mode && r.a === a && r.b === b)) ra.years = ra.years.filter(y => y !== year);
};
// Nov 22-23 2026: the Geneva day trip by train becomes Grenoble > Geneva > Chamonix by bus, Chamonix > Grenoble by train
ok(M.routesAll.some(r => r.mode === 'train' && r.a === 'Geneva' && r.b === 'Grenoble' && r.count === 2), 'Geneva train route');
legAdd(2026, 'train', 'Grenoble', 'Geneva', -1); legAdd(2026, 'train', 'Geneva', 'Grenoble', -1);
legAdd(2026, 'bus', 'Grenoble', 'Geneva'); legAdd(2026, 'bus', 'Geneva', 'Chamonix'); legAdd(2026, 'train', 'Chamonix', 'Grenoble');
// 2027
legAdd(2027, 'plane', 'New York', 'Houston'); legAdd(2027, 'plane', 'Houston', 'New York');
legAdd(2027, 'plane', 'New York', 'San Diego'); legAdd(2027, 'car', 'San Diego', 'Rosarito');
legAdd(2027, 'car', 'Rosarito', 'San Diego'); legAdd(2027, 'plane', 'San Diego', 'New York');
legAdd(2027, 'plane', 'New York', 'Addis Ababa'); legAdd(2027, 'plane', 'Addis Ababa', 'Cape Town');
legAdd(2027, 'plane', 'Cape Town', 'Addis Ababa'); legAdd(2027, 'plane', 'Addis Ababa', 'New York');
// map dots: leg ends and days
const city = n => { let c = M.cities.find(x => x.name === n); if (!c) { c = { name: n, lat: CC[n][0], lng: CC[n][1], count: 0, days: 0 }; M.cities.push(c); } return c; };
ok(city('Houston').days === 641 && city('New York').days === 129, 'MAPDATA cities already patched');
const bump = (n, count, days) => { const c = city(n); c.count += count; c.days += days; };
bump('Houston', 2, 5); bump('New York', 6, 38); bump('San Diego', 4, 0); bump('Rosarito', 2, 5);
bump('Addis Ababa', 4, 4); bump('Cape Town', 2, 7); bump('Chamonix', 2, 1); bump('Grenoble', 0, -1);
M.cities.sort((a, b) => b.count - a.count);
// Africa joins the continent ring; chords are flights between continents, rebuilt from SNAPSHOT.routes
if (!M.contNames.includes('AF')) { M.contNames.push('AF'); M.contLabels.AF = 'Africa'; }
const cont = (lat, lng) => lng < -30 ? 'NA' : (lat < -10 && lng > 100) ? 'OC' : (lng > 60) ? 'AS'
  : (lat > 36 || (lng < 30 && lat > 34)) ? 'EU' : (lng >= 34 && lat >= 12) ? 'ME' : 'AF';
const K = M.contNames.length, blank = () => Array.from({ length: K }, () => Array(K).fill(0));
const before = J(M.chordByYear[2022]) + J(M.chordByYear[2023]) + J(M.chordByYear[2024]) + J(M.chordByYear[2025]);
M.chordAll = blank(); M.chordByYear = {};
for (const r of S.routes) {
  const i = M.contNames.indexOf(cont(r.sLat, r.sLng)), j = M.contNames.indexOf(cont(r.eLat, r.eLng));
  (M.chordByYear[r.y] = M.chordByYear[r.y] || blank())[i][j]++; M.chordAll[i][j]++;
}
const pad5 = m => J(m.slice(0, 5).map(r => r.slice(0, 5)));
ok(pad5(M.chordByYear[2022]) + pad5(M.chordByYear[2023]) + pad5(M.chordByYear[2024]) + pad5(M.chordByYear[2025]) === before,
  'chord rebuild does not reproduce 2022 to 2025');

/* months */
ok(J(D.MONTHDAYS['5|0']) === J([['UAE', '🇦🇪', 9]]) && !D.MONTHDAYS['5|2'], 'MONTHDAYS already patched');
D.MONTHDAYS['5|0'] = [['UAE', '🇦🇪', 9], ['Mexico', '🇲🇽', 5]];
D.MONTHDAYS['5|2'] = [['South Africa', '🇿🇦', 7], ['Ethiopia', '🇪🇹', 4]];
ok(J(D.MONTHSTATES['5|0']) === J([['New York', '🗽', 22]]), 'MONTHSTATES already patched');
D.MONTHSTATES['5|0'] = [['New York', '🗽', 12], ['Texas', '🤠', 5]];
D.MONTHSTATES['5|1'] = [['New York', '🗽', 28]];
D.MONTHSTATES['5|2'] = [['New York', '🗽', 20]];

/* day by day strips (Jan 10 2027 on) */
const dc = D.DNA_COUNTRY;
ok(J(dc[dc.length - 1]) === J(['🇺🇸', 22]), 'DNA_COUNTRY tail');
dc.splice(dc.length - 1, 1, ['🇺🇸', 17], ['🇲🇽', 5], ['🇺🇸', 38], ['🇪🇹', 3], ['🇿🇦', 7], ['🇪🇹', 1], ['🇺🇸', 10]);
const ds = D.DNA_STATE;
ok(J(ds[ds.length - 1]) === J(['New York', 22]), 'DNA_STATE tail');
ds.splice(ds.length - 1, 1, ['New York', 10], ['Texas', 5], ['New York', 66]);
const total = a => a.reduce((s, [, n]) => s + n, 0);
ok(total(dc) === total(ds) && total(dc) === 1916, `strip length ${total(dc)} (Jan 1 2022 to Mar 31 2027 is 1916 days)`);

/* stays */
const cs = D.CITY_STAYS;
const gi = cs.findIndex(c => c[0] === '2026-11-23' && c[2] === 'Grenoble');
ok(gi >= 0 && cs[gi][1] === '2026-11-27', 'Grenoble stay');
cs.splice(gi, 1, ['2026-11-23', '2026-11-23', 'Chamonix', '🇫🇷'], ['2026-11-24', '2026-11-27', 'Grenoble', '🇫🇷']);
ok(J(cs[cs.length - 1]) === J(['2027-01-10', '2027-01-31', 'New York City', '🇺🇸']), 'CITY_STAYS tail');
cs.splice(cs.length - 1, 1,
  ['2027-01-10', '2027-01-19', 'New York City', '🇺🇸'], ['2027-01-20', '2027-01-24', 'Houston', '🇺🇸'],
  ['2027-01-25', '2027-01-26', 'New York City', '🇺🇸'], ['2027-01-27', '2027-01-31', 'Rosarito', '🇲🇽'],
  ['2027-02-01', '2027-03-10', 'New York City', '🇺🇸'], ['2027-03-11', '2027-03-13', 'Addis Ababa', '🇪🇹'],
  ['2027-03-14', '2027-03-20', 'Cape Town', '🇿🇦'], ['2027-03-21', '2027-03-21', 'Addis Ababa', '🇪🇹'],
  ['2027-03-22', '2027-03-31', 'New York City', '🇺🇸']);
const us = D.USSTAYS;
ok(J(us[us.length - 1]) === J({ s: '2027-01-10', e: '2027-01-31', st: 'New York' }), 'USSTAYS tail');
us.splice(us.length - 1, 1, { s: '2027-01-10', e: '2027-01-19', st: 'New York' }, { s: '2027-01-20', e: '2027-01-24', st: 'Texas' },
  { s: '2027-01-25', e: '2027-01-26', st: 'New York' }, { s: '2027-02-01', e: '2027-03-10', st: 'New York' }, { s: '2027-03-22', e: '2027-03-31', st: 'New York' });

/* firsts and lasts */
Object.assign(D.FIRSTARR_COUNTRY, { Ethiopia: '2027-03-10', 'South Africa': '2027-03-14' });
Object.assign(D.LASTVISIT_COUNTRY, { USA: '2027-03-21', Mexico: '2027-01-31', Ethiopia: '2027-03-21', 'South Africa': '2027-03-20' });
Object.assign(D.LASTVISIT_STATE, { Texas: '2027-01-24', 'New York': '2027-03-31' });
Object.assign(D.LASTVISIT_CITY, { Houston: '2027-01-24', 'New York City': '2027-03-31', Rosarito: '2027-01-31',
  'Addis Ababa': '2027-03-21', 'Cape Town': '2027-03-20', Chamonix: '2026-11-23' });

/* trips */
ok(D.TRIPS[D.TRIPS.length - 1].pn === 'UAE', 'TRIPS tail');
D.TRIPS.push(
  { s: '2027-01-27', e: '2027-01-31', d: 5, pn: 'Mexico', pf: '🇲🇽', rg: 'North America', cs: [{ f: '🇲🇽', n: 'Mexico', d: 5 }] },
  { s: '2027-03-10', e: '2027-03-21', d: 12, pn: 'South Africa', pf: '🇿🇦', rg: 'Africa', cs: [{ f: '🇪🇹', n: 'Ethiopia', d: 4 }, { f: '🇿🇦', n: 'South Africa', d: 7 }] });

putAll('app/data.js', src, D, ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHDAYS', 'MONTHSTATES', 'DNA_COUNTRY', 'DNA_STATE', 'CITY_STAYS', 'USSTAYS',
  'FIRSTARR_COUNTRY', 'LASTVISIT_COUNTRY', 'LASTVISIT_STATE', 'LASTVISIT_CITY', 'TRIPS']);

/* ---------------- config.js: what new places need to draw ---------------- */
const C = load('app/config.js');
const c = C.ctx;
ok(!c.FLAGNAME['🇪🇹'], 'config already patched');
Object.assign(c.COORD, { 'Addis Ababa': [8.98, 38.8], 'Cape Town': [-33.97, 18.6], Chamonix: [45.92, 6.87] });
Object.assign(c.CENTROID, { Ethiopia: [9.1, 40.5], 'South Africa': [-30.6, 22.9] });
Object.assign(c.POPDATA, { 'Addis Ababa': 5700000, 'Cape Town': 4800000, Chamonix: 8600 });
Object.assign(c.CITY_FLAG, { 'Addis Ababa': '🇪🇹', 'Cape Town': '🇿🇦', Chamonix: '🇫🇷' });
Object.assign(c.FLAGNAME, { '🇪🇹': 'Ethiopia', '🇿🇦': 'South Africa' });
Object.assign(c.STAMP_MOTIFS, { Ethiopia: ['☕', '⛪', '🏔️'], 'South Africa': ['⛰️', '🐧', '🦁'] });
putAll('app/config.js', C.src, c, ['COORD', 'CENTROID', 'POPDATA', 'CITY_FLAG', 'FLAGNAME', 'STAMP_MOTIFS']);

/* ---------------- index.html: the Year Overview's own leg list, Africa on the cities rail ---------------- */
const page = new URL('app/index.html', root);
let html = readFileSync(page, 'utf8');
const swap = (a, b) => { ok(html.split(a).length === 2, `index.html: not found once: ${a.slice(0, 60)}`); html = html.replace(a, b); };
swap('["2026-11-22","Grenoble","Geneva","train"],["2026-11-23","Geneva","Grenoble","train"]',
  '["2026-11-22","Grenoble","Geneva","ground"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Grenoble","train"]');
swap('["2027-01-09","Dubai","New York","plane"]]',
  '["2027-01-09","Dubai","New York","plane"],["2027-01-20","New York","Houston","plane"],["2027-01-24","Houston","New York","plane"],'
  + '["2027-01-27","New York","San Diego","plane"],["2027-01-27","San Diego","Rosarito","ground"],["2027-01-31","Rosarito","San Diego","ground"],'
  + '["2027-01-31","San Diego","New York","plane"],["2027-03-10","New York","Addis Ababa","plane"],["2027-03-14","Addis Ababa","Cape Town","plane"],'
  + '["2027-03-20","Cape Town","Addis Ababa","plane"],["2027-03-21","Addis Ababa","New York","plane"]]');
swap(`  {key:'america', name:'America', emoji:'\\u{1F30E}', region:'North America',
   regions:['North America','South America','Central America','Caribbean']}
];`, `  {key:'america', name:'America', emoji:'\\u{1F30E}', region:'North America',
   regions:['North America','South America','Central America','Caribbean']},
  {key:'africa',  name:'Africa',  emoji:'\\u{1F30D}', region:'Africa',
   regions:['Africa']}
];`);
writeFileSync(page, html);
console.log('patch: Chamonix, Jan to Mar 2027, Ethiopia and South Africa applied');
