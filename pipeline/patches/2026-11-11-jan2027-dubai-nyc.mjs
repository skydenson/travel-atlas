// Workbook change, Nov 11 2026: 2027 row 6 is now Dubai -> New York City on Jan 9 (it was Dubai ->
// Houston), and the Jan 19 Houston -> New York City row is gone. Jan 10-18, 2027 is New York, not Texas.
// Each constant is edited as data and checked against what it held before, so a second run fails loudly.
// Retire this script once pipeline/ generates data.js from the workbook.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const file = new URL('../../app/data.js', import.meta.url);
const src = readFileSync(file, 'utf8');
const lines = src.split('\n');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(src.replace(/^(const|let) /gm, 'var '), ctx);
const ok = (c, m) => { if (!c) throw new Error('patch: ' + m); };
const J = JSON.stringify;

/* SNAPSHOT: states and the 2027 routes */
const S = ctx.SNAPSHOT, Y = S.years.indexOf(2027);
const tx = S.states.find(s => s.name === 'Texas'), ny = S.states.find(s => s.name === 'New York');
ok(tx.days[Y] === 9 && ny.days[Y] === 13, 'SNAPSHOT states already changed');
tx.days[Y] = 0; ny.days[Y] = 22; tx.total -= 9; ny.total += 9;
const r27 = S.routes.filter(r => r.y === 2027);
ok(r27.length === 2 && r27[0].b === 'Houston' && r27[1].a === 'Houston', 'SNAPSHOT 2027 routes unexpected');
S.routes = S.routes.filter(r => r.y !== 2027).concat([{ y: 2027, a: 'Dubai', b: 'New York', sLat: r27[0].sLat, sLng: r27[0].sLng, eLat: r27[1].eLat, eLng: r27[1].eLng }]);

/* CITYDATA */
const hou = ctx.CITYDATA.find(c => c.name === 'Houston'), nyc = ctx.CITYDATA.find(c => c.name === 'New York City');
ok(hou.days[Y] === 9 && nyc.days[Y] === 13, 'CITYDATA already changed');
hou.days[Y] = 0; nyc.days[Y] = 22; hou.total -= 9; nyc.total += 9;

/* MAPDATA: routes, per year, city counts */
const M = ctx.MAPDATA;
const dh = M.routesAll.findIndex(r => r.a === 'Dubai' && r.b === 'Houston');
const hn = M.routesAll.find(r => r.a === 'Houston' && r.b === 'New York');
ok(dh >= 0 && M.routesAll[dh].count === 1 && hn.count === 12 && hn.years.includes(2027), 'MAPDATA routesAll unexpected');
const dhr = M.routesAll[dh];
const dn = { count: 1, mode: 'plane', a: 'Dubai', b: 'New York', sLat: dhr.sLat, sLng: dhr.sLng, eLat: hn.eLat, eLng: hn.eLng, years: [2027] };
M.routesAll.splice(dh, 1, dn);
hn.count = 11; hn.years = hn.years.filter(y => y !== 2027);
M.routesByYear[2027] = M.routesByYear[2027].filter(r => !(r.a === 'Dubai' && r.b === 'Houston') && !(r.a === 'Houston' && r.b === 'New York')).concat([{ ...dn }]);
ok(M.routesByYear[2027].length === 4, 'MAPDATA 2027 routes count');
const ch = M.cities.find(c => c.name === 'Houston'), cn = M.cities.find(c => c.name === 'New York');
ok(ch.count === 92 && ch.days === 650 && cn.days === 120, 'MAPDATA cities already changed');
ch.count -= 2; ch.days -= 9; cn.days += 9;

/* Months and the day by day state strip */
ok(J(ctx.MONTHSTATES['5|0']) === J([['New York', '🗽', 13], ['Texas', '🤠', 9]]), 'MONTHSTATES Jan 2027 unexpected');
ctx.MONTHSTATES['5|0'] = [['New York', '🗽', 22]];
const ds = ctx.DNA_STATE, n = ds.length;
ok(J(ds.slice(-2)) === J([['Texas', 9], ['New York', 13]]), 'DNA_STATE tail unexpected');
ds.splice(n - 2, 2, ['New York', 22]);

/* Stays and last visits */
const cs = ctx.CITY_STAYS;
ok(J(cs.slice(-2)) === J([['2027-01-10', '2027-01-18', 'Houston', '🇺🇸'], ['2027-01-19', '2027-01-31', 'New York City', '🇺🇸']]), 'CITY_STAYS tail unexpected');
cs.splice(cs.length - 2, 2, ['2027-01-10', '2027-01-31', 'New York City', '🇺🇸']);
const us = ctx.USSTAYS;
ok(J(us.slice(-2)) === J([{ s: '2027-01-10', e: '2027-01-18', st: 'Texas' }, { s: '2027-01-19', e: '2027-01-31', st: 'New York' }]), 'USSTAYS tail unexpected');
us.splice(us.length - 2, 2, { s: '2027-01-10', e: '2027-01-31', st: 'New York' });
const lastOf = (rows, test, end) => rows.filter(test).map(end).sort().pop();
ok(ctx.LASTVISIT_STATE.Texas === '2027-01-18' && ctx.LASTVISIT_CITY.Houston === '2027-01-18', 'last visits already changed');
ctx.LASTVISIT_STATE.Texas = lastOf(us, u => u.st === 'Texas', u => u.e);
ctx.LASTVISIT_CITY.Houston = lastOf(cs, c => c[2] === 'Houston', c => c[1]);
ok(ctx.LASTVISIT_STATE.Texas === '2026-12-16' && ctx.LASTVISIT_CITY.Houston === '2026-12-16', 'last visit recompute');

/* Write back: each constant stays on its own line, in the same declaration form */
const put = (name, value) => {
  const i = lines.findIndex(l => new RegExp(`^(const|let) ${name} *=`).test(l));
  ok(i >= 0, `${name} line not found`);
  const kw = lines[i].match(/^(const|let)/)[1];
  lines[i] = `${kw} ${name} = ${J(value)};`;
};
for (const k of ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHSTATES', 'DNA_STATE', 'CITY_STAYS', 'USSTAYS', 'LASTVISIT_STATE', 'LASTVISIT_CITY']) put(k, ctx[k]);
writeFileSync(file, lines.join('\n'));

/* The Year Overview keeps its own leg list in index.html */
const page = new URL('../../app/index.html', import.meta.url);
let html = readFileSync(page, 'utf8');
const oldLegs = '["2027-01-09","Dubai","Houston","plane"],["2027-01-19","Houston","New York","plane"]]';
ok(html.split(oldLegs).length === 2, 'index.html 2027 legs not found once');
html = html.replace(oldLegs, '["2027-01-09","Dubai","New York","plane"]]');
writeFileSync(page, html);
console.log('patch: Jan 2027 is now Dubai -> New York City, Jan 10-31 in New York');
