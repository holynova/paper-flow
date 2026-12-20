const fs = require('node:fs');
const path = require('node:path');

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const dist = path.resolve('dist');
const coversOut = path.join(dist, 'covers');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(coversOut, { recursive: true });

for (const file of ['index.html', 'app.js', 'books.js', 'qr.js', 'favicon.svg']) {
  fs.copyFileSync(file, path.join(dist, file));
}

const booksTxt = fs.readFileSync('books.js', 'utf8');
const list = JSON.parse(booksTxt.slice(booksTxt.indexOf('[')));
let copied = 0;
for (const b of list) {
  const src = path.join('covers', `${b.n}.jpg`);
  const dst = path.join(coversOut, `${b.n}.jpg`);
  if (!fs.existsSync(src)) throw new Error(`Missing cover for book n=${b.n} (${b.title})`);
  fs.copyFileSync(src, dst);
  copied++;
}

const builtHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
if (!builtHtml.includes(`v${pkg.version}`)) {
  throw new Error(`Missing version marker v${pkg.version} in dist/index.html`);
}

console.log(`Built dist/ v${pkg.version} (${copied} covers)`);
