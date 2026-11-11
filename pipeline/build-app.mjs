// dist/index.html -> www/ for the Android app.
// * CDN libraries (D3, TopoJSON, Globe.gl, SheetJS) are copied from node_modules, so the app works offline.
// * Google Fonts are downloaded into www/fonts when the network allows (it does on GitHub Actions);
//   if not, the page keeps the online links and falls back to system fonts when offline.
// * Noto Color Emoji is dropped: it only exists to fix Windows flags, and Android draws flags natively.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');
const src = join(root, 'dist', 'index.html');
if (!existsSync(src)) throw new Error('build-app: run pipeline/build.mjs first');
rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, 'lib'), { recursive: true });
let html = readFileSync(src, 'utf8');

const LIBS = [
  ['https://cdn.jsdelivr.net/npm/d3@7.9.0', 'd3/dist/d3.min.js', 'd3.min.js'],
  ['https://cdn.jsdelivr.net/npm/topojson-client@3.1.0', 'topojson-client/dist/topojson-client.min.js', 'topojson-client.min.js'],
  ['https://cdn.jsdelivr.net/npm/globe.gl@2.44.1/dist/globe.gl.min.js', 'globe.gl/dist/globe.gl.min.js', 'globe.gl.min.js'],
  ['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'xlsx/dist/xlsx.full.min.js', 'xlsx.full.min.js'],
];
for (const [url, from, to] of LIBS) {
  const tag = `<script crossorigin="anonymous" src="${url}"></script>`;
  if (!html.includes(tag)) throw new Error(`build-app: expected script tag for ${url} not found`);
  copyFileSync(join(root, 'node_modules', from), join(www, 'lib', to));
  html = html.replace(tag, `<script src="lib/${to}"></script>`);
}
if (/src="https:\/\/cdn\.jsdelivr\.net/.test(html)) throw new Error('build-app: a CDN script is still referenced');

// fonts
const links = [...html.matchAll(/<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet">/g)];
html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Color\+Emoji[^"]*" rel="stylesheet">\n?/, '');
let fontsOk = 0;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
mkdirSync(join(www, 'fonts'), { recursive: true });
let n = 0;
for (const [tag, href] of links) {
  if (href.includes('Noto+Color+Emoji')) continue;
  try {
    let css = await (await fetch(href.replace(/&amp;/g, '&'), { headers: { 'User-Agent': UA } })).text();
    if (!css.includes('@font-face')) throw new Error('no @font-face');
    // keep only the latin subsets: the page's text is English and the extended sets add megabytes
    css = css.replace(/\/\* ([\w-]+) \*\/\s*@font-face\s*{[^}]*}/g, (block, subset) => (subset === 'latin' || subset === 'latin-ext') ? block : '');
    const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]))];
    for (const u of urls) {
      const name = `f${n++}.woff2`;
      const buf = Buffer.from(await (await fetch(u)).arrayBuffer());
      writeFileSync(join(www, 'fonts', name), buf);
      css = css.split(u).join(`fonts/${name}`);
    }
    html = html.replace(tag, `<style>\n${css}</style>`);
    fontsOk++;
  } catch (e) {
    console.warn(`build-app: font left online (${e.message}): ${href.slice(0, 90)}`);
  }
}
html = html.replace(/<link rel="preconnect" href="https:\/\/fonts\.g[^"]+"( crossorigin)?>\n?/g, m => fontsOk ? '' : m);

writeFileSync(join(www, 'index.html'), html);
console.log(`build-app: www/index.html (${(html.length / 1e6).toFixed(2)} MB), ${LIBS.length} libraries local, ${fontsOk}/${links.length - 1} font sheets bundled (${n} files)`);
