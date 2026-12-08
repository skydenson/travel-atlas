// Dec 8 2026, by request: Switzerland gets its one day on the France trip (Geneva, Nov 22) and New York gives
// up a day to make room (the trip now runs Nov 18 to 29). Switzerland stays 2 days in 2026 (Geneva and Zurich).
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
const ny = S.states.find(s => s.name === 'New York'); ok(ny.days[4] === 86, 'SNAPSHOT already patched');
ny.days[4] = 85; ny.total -= 1;
S.totalUSDays -= 1; S.totalDaysAbroad += 1; ok(S.totalUSDays === 1606 && S.totalDaysAbroad === 310, 'totals');
const nyc = D.CITYDATA.find(c => c.name === 'New York City'); ok(nyc.days[4] === 85, 'NYC'); nyc.days[4] = 84; nyc.total -= 1;
const city = n => D.MAPDATA.cities.find(x => x.name === n);
ok(city('Geneva').days === 0, 'Geneva dot'); city('Geneva').days = 1; city('New York').days -= 1;

ok(J(D.MONTHDAYS['4|10']) === J([['France', '🇫🇷', 9], ['Portugal', '🇵🇹', 2]]), 'MONTHDAYS Nov 2026');
D.MONTHDAYS['4|10'] = [['France', '🇫🇷', 9], ['Portugal', '🇵🇹', 2], ['Switzerland', '🇨🇭', 1]];
ok(J(D.MONTHSTATES['4|10']) === J([['New York', '🗽', 19]]), 'MONTHSTATES Nov 2026');
D.MONTHSTATES['4|10'] = [['New York', '🗽', 18]];

/* day strip: New York to Nov 17, Lisbon 18, France 19 to 21, Geneva 22, France 23 to 28, Porto 29 */
const at = (runs, iso) => { let d = Date.parse(D.DNA_START + 'T00:00:00Z'); for (let i = 0; i < runs.length; i++) { const s = new Date(d).toISOString().slice(0, 10); if (s === iso) return i; d += runs[i][1] * 864e5; } return -1; };
const dc = D.DNA_COUNTRY, i = at(dc, '2026-11-19');
ok(i > 0 && J(dc.slice(i, i + 3)) === J([['🇵🇹', 1], ['🇫🇷', 9], ['🇵🇹', 1]]) && dc[i - 1][0] === '🇺🇸', 'DNA_COUNTRY Nov 2026');
dc[i - 1][1] -= 1;
dc.splice(i, 2, ['🇵🇹', 1], ['🇫🇷', 3], ['🇨🇭', 1], ['🇫🇷', 6]);

const cs = D.CITY_STAYS, a = cs.findIndex(c => c[0] === '2026-11-01' && c[2] === 'New York City');
ok(a >= 0 && cs[a][1] === '2026-11-18' && cs[a + 10][2] === 'Porto', 'CITY_STAYS Nov 2026');
cs.splice(a, 11,
  ['2026-11-01', '2026-11-17', 'New York City', '🇺🇸'], ['2026-11-18', '2026-11-18', 'Lisbon', '🇵🇹'],
  ['2026-11-19', '2026-11-19', 'Paris', '🇫🇷'], ['2026-11-20', '2026-11-21', 'Grenoble', '🇫🇷'],
  ['2026-11-22', '2026-11-22', 'Geneva', '🇨🇭'], ['2026-11-23', '2026-11-23', 'Chamonix', '🇫🇷'],
  ['2026-11-24', '2026-11-24', 'Annecy', '🇫🇷'], ['2026-11-25', '2026-11-25', 'Grenoble', '🇫🇷'],
  ['2026-11-26', '2026-11-26', 'Lyon', '🇫🇷'], ['2026-11-27', '2026-11-27', 'Grenoble', '🇫🇷'],
  ['2026-11-28', '2026-11-28', 'Paris', '🇫🇷']);
const us = D.USSTAYS.find(s => s.s === '2026-11-01'); ok(us && us.e === '2026-11-18', 'USSTAYS'); us.e = '2026-11-17';

const t = D.TRIPS.find(x => x.s === '2026-11-19' && x.pn === 'France'); ok(t && t.d === 11, 'France trip');
t.s = '2026-11-18'; t.d = 12; t.cs = [{ f: '🇫🇷', n: 'France', d: 9 }, { f: '🇵🇹', n: 'Portugal', d: 2 }, { f: '🇨🇭', n: 'Switzerland', d: 1 }];

putAll('app/data.js', src, D, ['SNAPSHOT', 'CITYDATA', 'MAPDATA', 'MONTHDAYS', 'MONTHSTATES', 'DNA_COUNTRY', 'CITY_STAYS', 'USSTAYS', 'TRIPS']);
console.log('patch: Geneva day on the France trip, one New York day fewer, applied');
