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

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
console.log(`build: dist/index.html (${(html.length / 1e6).toFixed(2)} MB), inlined ${used.join(', ')}`);
