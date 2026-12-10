// Inline app/ into one self contained page: dist/index.html.
// Every <script src="X.js"></script> that points at a local file is replaced by its contents,
// so the published artifact stays a single file while the repo keeps data apart from code.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'app');
const out = join(root, 'dist');

let html = readFileSync(join(app, 'index.html'), 'utf8');
const local = /<script src="([\w.-]+\.js)"><\/script>/g;
const used = [];
html = html.replace(local, (tag, name) => {
  const p = join(app, name);
  if (!existsSync(p)) throw new Error(`build: ${name} is referenced by index.html but missing from app/`);
  used.push(name);
  const js = readFileSync(p, 'utf8');
  if (js.includes('</script')) throw new Error(`build: ${name} contains "</script", which would end the inline block early`);
  return '<script>\n' + js + '</script>';
});
if (!used.length) throw new Error('build: no local scripts found to inline');

// ATLAS_UNTIL=YYYY-MM-DD builds a copy that ends on that day (the TIME RANGE code in the page cuts every
// table there before anything draws), e.g. the 2022 to 2026 copy for family.
const until = process.env.ATLAS_UNTIL;
if (until) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) throw new Error('build: ATLAS_UNTIL must be YYYY-MM-DD');
  const head = '<head>';
  if (!html.includes(head)) throw new Error('build: no <head> to inject ATLAS_UNTIL into');
  html = html.replace(head, `${head}\n<script>window.ATLAS_UNTIL='${until}';</script>`);
  const span = /Where every day was spent · 2022–\d{4}/;
  if (!span.test(html)) throw new Error('build: year span caption not found');
  html = html.replace(span, `Where every day was spent · 2022–${until.slice(0, 4)}`);
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
console.log(`build: dist/index.html (${(html.length / 1e6).toFixed(2)} MB), inlined ${used.join(', ')}${until ? ', ends ' + until : ''}`);
