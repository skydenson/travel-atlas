// The arrival gap walk: one country for every calendar day, from the log alone.
//   * a day belongs to the last place arrived at on that day; until the next arrival you stay put
//   * "X / Y" arrivals (Singapore / JB) are ambiguous, so the country you were in carries on
//   * a cruise leg out to "Oversea" makes the following days sea days (🌊)
//   * a cruise port call (arrive at a port and sail again the same day) credits the port
// Days before the first leg belong to the home country.
export const SEA = '🌊';

export function walkDays(legs, { start, end, home = '🇺🇸', sea = 'Oversea' }) {
  const L = legs.filter(l => l.date).slice().sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : (a.sheet - b.sheet) || (a.row - b.row));
  const d0 = Date.parse(start + 'T00:00:00Z');
  const n = Math.round((Date.parse(end + 'T00:00:00Z') - d0) / 864e5) + 1;
  const iso = i => new Date(d0 + i * 864e5).toISOString().slice(0, 10);
  const days = [];
  let cur = home, j = 0;
  for (let i = 0; i < n; i++) {
    const day = iso(i);
    let port = null;
    while (j < L.length && L[j].date <= day) {
      const l = L[j++];
      if (l.arr === sea) { cur = SEA; continue; }
      if (l.arr.includes('/')) continue;
      cur = l.flag || cur;
      if (l.date === day && l.mode === 'cruise') port = cur;
    }
    days.push(cur === SEA && port ? port : cur);
  }
  return { start, days, iso };
}

export const rle = days => days.reduce((r, f) => {
  if (r.length && r[r.length - 1][0] === f) r[r.length - 1][1]++; else r.push([f, 1]);
  return r;
}, []);
