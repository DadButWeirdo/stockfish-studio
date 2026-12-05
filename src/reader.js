// Local chess.com board reader: finds the board in a screenshot, then recognises
// pieces by silhouette. Pure JS, no network. Input: RGBA pixels (ImageData.data).
import { TEMPLATES } from './templates.js';

const N = 48, C = 11, KEYS = 32768;
let TPL = null;

function templates() {
  if (TPL) return TPL;
  TPL = {};
  for (const [t, b64] of Object.entries(TEMPLATES)) {
    const bin = atob(b64), bits = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) bits[i] = (bin.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    const list = [bits];
    if (t === 'N') { // a knight may face either way
      const m = new Uint8Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) m[y * N + x] = bits[y * N + (N - 1 - x)];
      list.push(m);
    }
    TPL[t] = list;
  }
  return TPL;
}

export function findBoard(d, W, H) {
  const cnt = new Int32Array(KEYS);
  for (let i = 0; i < d.length; i += 4) cnt[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)]++;
  const order = [...cnt.keys()].filter(k => cnt[k]).sort((a, b) => cnt[b] - cnt[a]).slice(0, 24);
  const idx = new Int16Array(KEYS).fill(-1), cands = [];
  for (const k of order) {
    const r = (k >> 10) * 8, g = ((k >> 5) & 31) * 8, b = (k & 31) * 8;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 20 || cnt[k] < 0.002 * W * H) continue;
    idx[k] = cands.length; cands.push(k);
  }
  const rows = cands.map(() => new Int32Array(H)), cols = cands.map(() => new Int32Array(W));
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p += 4) {
    const c = idx[((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)];
    if (c >= 0) { rows[c][y]++; cols[c][x]++; }
  }
  const span = (a, b, n) => {
    let max = 0; for (let i = 0; i < n; i++) max = Math.max(max, a[i] + b[i]);
    let lo = -1, hi = -1; for (let i = 0; i < n; i++) if (a[i] + b[i] > 0.35 * max) { if (lo < 0) lo = i; hi = i; }
    return [lo, hi + 1];
  };
  let best = null;
  for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) {
    const [y0, y1] = span(rows[i], rows[j], H), [x0, x1] = span(cols[i], cols[j], W);
    const bw = x1 - x0, bh = y1 - y0;
    if (y0 < 0 || x0 < 0 || bw < 160 || bh < 160 || Math.abs(bw - bh) > 0.04 * Math.max(bw, bh)) continue;
    let fi = 0, fj = 0;
    for (let y = y0; y < y1; y++) { fi += rows[i][y]; fj += rows[j][y]; }
    fi /= bw * bh; fj /= bw * bh;
    if (Math.min(fi, fj) < 0.12) continue;
    if (!best || fi + fj > best[0]) best = [fi + fj, x0, y0, (bw + bh) / 2];
  }
  return best ? { x: best[1] - 1, y: best[2] - 1, side: best[3] + 2 } : null; // +1px: anti-aliased edges
}

function sampleCell(d, W, H, bx0, by0, bx1, by1) {
  bx0 = Math.max(0, bx0); by0 = Math.max(0, by0); bx1 = Math.min(W, bx1); by1 = Math.min(H, by1);
  const out = new Int16Array(N * N * 3), sw = (bx1 - bx0) / N, sh = (by1 - by0) / N;
  for (let ty = 0; ty < N; ty++) {
    const ya = Math.floor(by0 + ty * sh), yb = Math.max(ya + 1, Math.ceil(by0 + (ty + 1) * sh));
    for (let tx = 0; tx < N; tx++) {
      const xa = Math.floor(bx0 + tx * sw), xb = Math.max(xa + 1, Math.ceil(bx0 + (tx + 1) * sw));
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = ya; y < yb && y < H; y++) for (let x = xa; x < xb && x < W; x++) {
        const p = (y * W + x) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; n++;
      }
      const o = (ty * N + tx) * 3; n = n || 1;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return out;
}

const median = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

function background(cell) {
  const px = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ring = (y < 2 && x >= C) || (x < 2 && y >= C) || (y >= N - 2 && x < N - C) || (x >= N - 2 && y < N - C);
    if (ring) px.push(cell.subarray((y * N + x) * 3, (y * N + x) * 3 + 3));
  }
  return [0, 1, 2].map(c => median(px.map(p => p[c])));
}

const diffAt = (cell, bg, i) =>
  Math.abs(cell[i * 3] - bg[0]) + Math.abs(cell[i * 3 + 1] - bg[1]) + Math.abs(cell[i * 3 + 2] - bg[2]);

function fillHoles(mask) {
  const reach = new Uint8Array(N * N), stack = [];
  const seed = i => { if (!mask[i] && !reach[i]) { reach[i] = 1; stack.push(i); } };
  for (let k = 0; k < N; k++) { seed(k); seed((N - 1) * N + k); seed(k * N); seed(k * N + N - 1); }
  while (stack.length) {
    const i = stack.pop(), y = (i / N) | 0, x = i % N;
    if (y > 0) seed(i - N); if (y < N - 1) seed(i + N); if (x > 0) seed(i - 1); if (x < N - 1) seed(i + 1);
  }
  return mask.map((_, i) => (reach[i] ? 0 : 1));
}

function silhouette(cell) {
  const bg = background(cell), mask = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const corner = (y < C && x < C) || (y >= N - C && x >= N - C);
    mask[y * N + x] = !corner && diffAt(cell, bg, y * N + x) > 80 ? 1 : 0;
  }
  return fillHoles(mask);
}

function erode(m, n = 3) {
  for (let k = 0; k < n; k++) {
    const e = Uint8Array.from(m);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (m[i] && !((y > 0 && !m[i - N]) || (y < N - 1 && !m[i + N]) || (x > 0 && !m[i - 1]) || (x < N - 1 && !m[i + 1]))) continue;
      e[i] = 0;
    }
    m = e;
  }
  return m;
}

function classify(sil) {
  let best = [0, null];
  for (const [t, list] of Object.entries(templates())) for (const tp of list) {
    let a = 0, o = 0;
    for (let i = 0; i < N * N; i++) { a += sil[i] & tp[i]; o += sil[i] | tp[i]; }
    const iou = a / Math.max(1, o);
    if (iou > best[0]) best = [iou, t];
  }
  return best;
}

function labelInk(cell) {
  const bg = background(cell); let n = 0;
  for (let y = 1; y < C; y++) for (let x = 1; x < C; x++) if (diffAt(cell, bg, y * N + x) > 80) n++;
  return n;
}

/** Returns { rows (as displayed), bottom: 'white'|'black'|null, unknown: [] } */
export function readPosition(d, W, H) {
  const f = findBoard(d, W, H);
  if (!f) throw new Error("Couldn't find a chess board in that image. Make sure the whole board is visible.");
  const s = f.side / 8, rows = [], unknown = [], left = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    for (let c = 0; c < 8; c++) {
      const cell = sampleCell(d, W, H, f.x + c * s, f.y + r * s, f.x + (c + 1) * s, f.y + (r + 1) * s);
      if (c === 0) left.push(labelInk(cell));
      const sil = silhouette(cell);
      let area = 0; for (let i = 0; i < N * N; i++) area += sil[i];
      if (area / (N * N) < 0.08) { row += '.'; continue; }
      const [iou, t] = classify(sil);
      if (iou < 0.6) { row += '.'; unknown.push('abcdefgh'[c] + (8 - r) + ' (as displayed)'); continue; }
      const inner = erode(sil), use = inner.some(v => v) ? inner : sil, lum = [];
      for (let i = 0; i < N * N; i++) if (use[i]) lum.push(0.299 * cell[i * 3] + 0.587 * cell[i * 3 + 1] + 0.114 * cell[i * 3 + 2]);
      row += median(lum) > 170 ? t : t.toLowerCase();
    }
    rows.push(row);
  }
  const top = left[0], bot = left[7];
  let bottom = null; // '8' has more ink than '1': tells us which way the board faces
  if (Math.max(top, bot) > 0 && Math.min(top, bot) / Math.max(top, bot) < 0.75) bottom = top > bot ? 'white' : 'black';
  return { rows, bottom, unknown };
}

function sniffType(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return 'image/webp';
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
  return '';
}

// Decode an image file. createImageBitmap is strict (it rejects slightly truncated files
// and files without a MIME type); an <img> element is lenient, so it is the fallback.
async function decode(file) {
  const buf = await file.arrayBuffer();
  if (!buf.byteLength) throw new Error('That file is empty - pick the screenshot again.');
  const type = sniffType(new Uint8Array(buf, 0, Math.min(16, buf.byteLength))) || file.type;
  const blob = new Blob([buf], { type });
  try { return await createImageBitmap(blob); } catch (e) { /* fall through */ }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch (e) {
    throw new Error('Could not open that image (' + (type || 'unknown type') + '). Try a PNG or JPEG screenshot.');
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/** Browser helper: File/Blob -> readPosition */
export async function readScreenshot(file) {
  const src = await decode(file);
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  return readPosition(img.data, img.width, img.height);
}
