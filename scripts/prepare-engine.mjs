// Copies a single-threaded Stockfish WASM build from node_modules into public/engine.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('node_modules/stockfish');
const dirs = ['bin', 'src', '.'].map(d => path.join(root, d)).filter(d => fs.existsSync(d));
const cands = [];
for (const d of dirs) for (const f of fs.readdirSync(d)) {
  if (/^stockfish.*\.js$/i.test(f) && fs.existsSync(path.join(d, f.replace(/\.js$/, '.wasm')))) cands.push({ d, f });
}
const score = f => (/single/.test(f) ? 4 : 0) + (/lite/.test(f) ? 2 : 0) - (/asm/.test(f) ? 8 : 0) - (/multi|thread/.test(f) ? 4 : 0);
cands.sort((a, b) => score(b.f) - score(a.f));
if (!cands.length) throw new Error('No Stockfish WASM build found in node_modules/stockfish (run npm install first).');

const { d, f } = cands[0], base = f.replace(/\.js$/, '');
const out = path.resolve('public/engine');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const x of fs.readdirSync(d)) if (x.startsWith(base)) fs.copyFileSync(path.join(d, x), path.join(out, x));
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ js: f }));
console.log('Engine bundled:', f);
