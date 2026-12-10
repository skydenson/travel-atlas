// Workbook change, Dec 10 2026.
//   Nov 2026: New York > Lisbon on the 18th, the bus through Geneva to Chamonix on the 21st, Annecy on the 22nd.
//     France stays 9 days and New York 85, as asked (the workbook's France 12 / New York 83 is not used).
//   2027: Houston now Feb 18 to 21 (was Jan 20 to 24), Rosarito Jan 28 to 31, Addis Ababa back to New York Mar 24.
//     Texas 3, Mexico 3, Ethiopia 7; New York 58 counted from the day record (the workbook's 2027 New York cells are partial).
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
const at = (runs, iso) => { let d = Date.parse(D.DNA_START + 'T00:00:00Z'); for (let i = 0; i < runs.length; i++) { const s = new Date(d).toISOString().slice(0, 10); if (s === iso) return i; d += runs[i][1] * 864e5; } return -1; };

/* ---- November 2026: France stays 9 days (as asked); the bus through Geneva was the 21st ---- */
const dc = D.DNA_COUNTRY, i = at(dc, '2026-11-19');
ok(i > 0 && J(dc.slice(i, i + 3)) === J([['🇫🇷', 3], ['🇨🇭', 1], ['🇫🇷', 6]]), 'DNA_COUNTRY Nov 2026');
dc.splice(i, 3, ['🇫🇷', 2], ['🇨🇭', 1], ['🇫🇷', 7]);
const cs = D.CITY_STAYS, a = cs.findIndex(c => c[0] === '2026-11-20' && c[2] === 'Grenoble');
ok(a > 0 && cs[a][1] === '2026-11-21' && cs[a + 3][2] === 'Annecy' && cs[a + 4][2] === 'Grenoble', 'CITY_STAYS Nov 2026');
cs.splice(a, 5, ['2026-11-20', '2026-11-20', 'Grenoble', '🇫🇷'], ['2026-11-21', '2026-11-21', 'Geneva', '🇨🇭'],
  ['2026-11-22', '2026-11-22', 'Chamonix', '🇫🇷'], ['2026-11-23', '2026-11-23', 'Annecy', '🇫🇷'], ['2026-11-24', '2026-11-25', 'Grenoble', '🇫🇷']);
D.LASTVISIT_CITY.Geneva = '2026-11-21';

/* ---- 2027: Houston moves to Feb 18 to 21, Rosarito is Jan 28 to 31, Addis Ababa until Mar 24 ---- */
const j = at(dc, '2027-01-10');
ok(j > 0 && J(dc.slice(j)) === J([['🇺🇸', 17], ['🇲🇽', 5], ['🇺🇸', 38], ['🇪🇹', 3], ['🇿🇦', 7], ['🇪🇹', 1], ['🇺🇸', 10]]), 'DNA_COUNTRY 2027');
dc.splice(j, dc.length - j, ['🇺🇸', 18], ['🇲🇽', 3], ['🇺🇸', 39], ['🇪🇹', 3], ['🇿🇦', 7], ['🇪🇹', 4], ['🇺🇸', 7]);
const ds = D.DNA_STATE, k = at(ds, '2027-01-10');
ok(k > 0 && J(ds.slice(k)) === J([['New York', 10], ['Texas', 5], ['New York', 17], ['Pennsylvania', 3], ['New York', 46]]), 'DNA_STATE 2027');
ds.splice(k, ds.length - k, ['New York', 32], ['Pennsylvania', 3], ['New York', 4], ['Texas', 3], ['New York', 39]);
const runLen = r => r.reduce((t, x) => t + x[1], 0); ok(runLen(dc) === runLen(ds), 'strips the same length');

const c0 = cs.findIndex(c => c[0] === '2027-01-10'); ok(c0 > 0 && cs.length - c0 === 11, 'CITY_STAYS 2027');
cs.splice(c0, cs.length - c0,
  ['2027-01-10', '2027-01-27', 'New York City', '🇺🇸'], ['2027-01-28', '2027-01-30', 'Rosarito', '🇲🇽'],
  ['2027-01-31', '2027-02-10', 'New York City', '🇺🇸'], ['2027-02-11', '2027-02-13', 'Philadelphia', '🇺🇸'],
  ['2027-02-14', '2027-02-17', 'New York City', '🇺🇸'], ['2027-02-18', '2027-02-20', 'Houston', '🇺🇸'],
  ['2027-02-21', '2027-03-10', 'New York City', '🇺🇸'], ['2027-03-11', '2027-03-13', 'Addis Ababa', '🇪🇹'],
  ['2027-03-14', '2027-03-20', 'Cape Town', '🇿🇦'], ['2027-03-21', '2027-03-24', 'Addis Ababa', '🇪🇹'],
  ['2027-03-25', '2027-03-31', 'New York City', '🇺🇸']);
const u0 = D.USSTAYS.findIndex(s => s.s === '2027-01-10'); ok(u0 > 0 && D.USSTAYS.length - u0 === 7, 'USSTAYS 2027');
D.USSTAYS.splice(u0, D.USSTAYS.length - u0,
  { s: '2027-01-10', e: '2027-01-27', st: 'New York' }, { s: '2027-01-31', e: '2027-02-10', st: 'New York' },
  { s: '2027-02-11', e: '2027-02-13', st: 'Pennsylvania' }, { s: '2027-02-14', e: '2027-02-17', st: 'New York' },
  { s: '2027-02-18', e: '2027-02-20', st: 'Texas' }, { s: '2027-02-21', e: '2027-03-10', st: 'New York' },
  { s: '2027-03-25', e: '2027-03-31', st: 'New York' });

ok(J(D.MONTHDAYS['5|0']) === J([['UAE', '🇦🇪', 9], ['Mexico', '🇲🇽', 5]]), 'MONTHDAYS Jan 2027');
D.MONTHDAYS['5|0'] = [['UAE', '🇦🇪', 9], ['Mexico', '🇲🇽', 3]];
D.MONTHDAYS['5|2'] = [['South Africa', '🇿🇦', 7], ['Ethiopia', '🇪🇹', 7]];
ok(J(D.MONTHSTATES['5|0']) === J([['New York', '🗽', 12], ['Texas', '🤠', 5]]), 'MONTHSTATES Jan 2027');
D.MONTHSTATES['5|0'] = [['New York', '🗽', 19]];
D.MONTHSTATES['5|1'] = [['New York', '🗽', 22], ['Pennsylvania', '🔔', 3], ['Texas', '🤠', 3]];
D.MONTHSTATES['5|2'] = [['New York', '🗽', 17]];

const set = (list, name, v) => { const x = list.find(r => r.name === name); ok(x, 'missing ' + name); x.total += v - x.days[5]; x.days[5] = v; };
ok(S.states.find(s => s.name === 'Texas').days[5] === 5, 'SNAPSHOT already patched');
set(S.states, 'Texas', 3); set(S.states, 'New York', 58);
set(S.countries, 'Mexico', 3); set(S.countries, 'Ethiopia', 7);
S.totalDaysAbroad += 1; S.totalUSDays -= 1; ok(S.totalDaysAbroad === 311 && S.totalUSDays === 1605, 'totals');
S.countries.sort((x, y) => y.total - x.total); S.states.sort((x, y) => y.total - x.total);
set(D.CITYDATA, 'Houston', 3); set(D.CITYDATA, 'New York City', 58); set(D.CITYDATA, 'Rosarito', 3); set(D.CITYDATA, 'Addis Ababa', 7);
D.CITYDATA.sort((x, y) => y.total - x.total);
const city = n => D.MAPDATA.cities.find(x => x.name === n);
city('Houston').days -= 2; city('New York').days += 1; city('Rosarito').days -= 2; city('Addis Ababa').days += 3;

const t1 = D.TRIPS.find(x => x.s === '2027-01-27' && x.pn === 'Mexico'); ok(t1, 'Mexico trip');
Object.assign(t1, { s: '2027-01-28', e: '2027-01-30', d: 3, cs: [{ f: '🇲🇽', n: 'Mexico', d: 3 }] });
const t2 = D.TRIPS.find(x => x.s === '2027-03-10' && x.pn === 'South Africa'); ok(t2 && t2.d === 12, 'South Africa trip');
Object.assign(t2, { e: '2027-03-24', d: 15, cs: [{ f: '🇪🇹', n: 'Ethiopia', d: 7 }, { f: '🇿🇦', n: 'South Africa', d: 7 }] });
Object.assign(D.LASTVISIT_CITY, { Houston: '2027-02-21', 'Addis Ababa': '2027-03-24' });
Object.assign(D.LASTVISIT_COUNTRY, { Ethiopia: '2027-03-24' });
Object.assign(D.LASTVISIT_STATE, { Texas: '2027-02-21' });

putAll('app/data.js', src, D, ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHDAYS', 'MONTHSTATES', 'DNA_COUNTRY', 'DNA_STATE', 'CITY_STAYS', 'USSTAYS', 'TRIPS', 'LASTVISIT_CITY', 'LASTVISIT_COUNTRY', 'LASTVISIT_STATE']);

/* ---------------- index.html: Year Overview leg list ---------------- */
const page = new URL('app/index.html', root);
let html = readFileSync(page, 'utf8');
const swap = (x, y) => { ok(html.split(x).length === 2, `index.html: not found once: ${x.slice(0, 60)}`); html = html.replace(x, y); };
swap('["2026-11-19","New York","Lisbon","plane"]', '["2026-11-18","New York","Lisbon","plane"]');
swap('["2026-11-22","Grenoble","Geneva","ground"],["2026-11-22","Geneva","Chamonix","ground"],["2026-11-23","Chamonix","Annecy","ground"]',
  '["2026-11-21","Grenoble","Geneva","ground"],["2026-11-21","Geneva","Chamonix","ground"],["2026-11-22","Chamonix","Annecy","ground"]');
swap('["2027-01-20","New York","Houston","plane"],["2027-01-24","Houston","New York","plane"],["2027-01-27","New York","San Diego","plane"],["2027-01-27","San Diego","Rosarito","ground"],["2027-01-31","Rosarito","San Diego","ground"],["2027-01-31","San Diego","New York","plane"],["2027-02-11","New York","Philadelphia","train"],["2027-02-14","Philadelphia","New York","train"],',
  '["2027-01-28","New York","San Diego","plane"],["2027-01-28","San Diego","Rosarito","ground"],["2027-01-31","Rosarito","San Diego","ground"],["2027-01-31","San Diego","New York","plane"],["2027-02-11","New York","Philadelphia","train"],["2027-02-14","Philadelphia","New York","train"],["2027-02-18","New York","Houston","plane"],["2027-02-21","Houston","New York","plane"],');
swap('["2027-03-21","Addis Ababa","New York","plane"]', '["2027-03-24","Addis Ababa","New York","plane"]');
writeFileSync(page, html);
console.log('patch: Dec 10 workbook (Nov bus dates, Houston in Feb, Rosarito Jan 28, Addis until Mar 24) applied');
