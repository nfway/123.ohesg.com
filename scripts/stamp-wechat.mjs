import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WECHAT_DIR = resolve(__dirname, '../public/tools/wechat');
const INDEX_PATH = resolve(WECHAT_DIR, 'index.html');
const ASSETS = ['style.css', 'themes.js', 'markdown.js', 'app.js'];

function shortHash(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);
}

const hashes = Object.fromEntries(ASSETS.map((f) => [f, shortHash(resolve(WECHAT_DIR, f))]));
let html = readFileSync(INDEX_PATH, 'utf8');

html = html.replace(/href="style\.css(?:\?v=[0-9a-f]+)?"/, `href="style.css?v=${hashes['style.css']}"`);
for (const jsFile of ['themes.js', 'markdown.js', 'app.js']) {
  html = html.replace(
    new RegExp(`src="${jsFile.replace('.', '\\.')}(?:\\?v=[0-9a-f]+)?"`),
    `src="${jsFile}?v=${hashes[jsFile]}"`
  );
}

writeFileSync(INDEX_PATH, html, 'utf8');
console.log('Stamped public/tools/wechat/index.html:', hashes);
