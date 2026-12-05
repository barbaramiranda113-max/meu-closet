// Recorte de fundo das fotos das peças — roda 100% no aparelho.
// 1) recorte automático por "inundação" a partir das bordas da foto
// 2) borracha / restaurar para acertar na mão
// 3) (opcional, precisa de internet) recorte com IA

const MAX_WORK = 820;   // lado maior durante a edição
const MAX_OUT = 720;    // lado maior da peça salva

function srgb2lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
const LIN = new Float32Array(256).map((_, i) => srgb2lin(i));

function rgb2lab(r, g, b, out, o) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  let x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  let y = (R * 0.2126729 + G * 0.7151522 + B * 0.0721750);
  let z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  out[o] = 116 * y - 16;
  out[o + 1] = 500 * (x - y);
  out[o + 2] = 200 * (y - z);
}

export class CutoutEditor {
  constructor(displayCanvas) {
    this.view = displayCanvas;
    this.vctx = displayCanvas.getContext('2d');
    this.w = 0; this.h = 0;
    this.undoStack = [];
    this.bgPick = null;     // [L,a,b] escolhido na mão
    this.tol = 18;
  }

  async load(blobOrBitmap) {
    const bmp = blobOrBitmap instanceof Blob
      ? await createImageBitmap(blobOrBitmap, { imageOrientation: 'from-image' })
      : blobOrBitmap;
    const sc = Math.min(1, MAX_WORK / Math.max(bmp.width, bmp.height));
    this.w = Math.max(2, Math.round(bmp.width * sc));
    this.h = Math.max(2, Math.round(bmp.height * sc));
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0, this.w, this.h);
    this.src = cx.getImageData(0, 0, this.w, this.h);
    const n = this.w * this.h;
    this.lab = new Float32Array(n * 3);
    const d = this.src.data;
    for (let i = 0; i < n; i++) rgb2lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], this.lab, i * 3);
    this.sm = this._blurLab(this.lab, this.w, this.h, 1);
    this.alpha = new Uint8ClampedArray(n);
    this.auto = new Uint8ClampedArray(n);
    this.out = new ImageData(new Uint8ClampedArray(d), this.w, this.h); // cópia RGB com alpha própria
    this.off = document.createElement('canvas');
    this.off.width = this.w; this.off.height = this.h;
    this.offCtx = this.off.getContext('2d');
    this.view.width = this.w; this.view.height = this.h;
    this.bgPick = null;
    this.undoStack = [];
    // tenta o recorte padrão; se a peça "sumiu" (branco no branco, por ex.), fica mais exigente
    let best = { t: 18, f: -1 };
    for (const t of [18, 12, 8, 5]) {
      this.autoCut(t);
      const f = this.fgFraction();
      if (f > best.f) best = { t, f };
      if (f >= 0.04) return;
    }
    this.autoCut(best.t);
    if (best.f < 0.04 && this.modelCut() && this.fgFraction() < 0.04) this.autoCut(best.t);
  }

  fgFraction() {
    let c = 0; const a = this.alpha;
    for (let i = 0; i < a.length; i += 3) if (a[i] > 128) c++;
    return c / Math.ceil(a.length / 3);
  }

  _blurLab(src, w, h, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    const win = 2 * r + 1;
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = sum / win;
        const add = Math.min(w - 1, x + r + 1), sub = Math.max(0, x - r);
        sum += src[(y * w + add) * 3 + c] - src[(y * w + sub) * 3 + c];
      }
    }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 3 + c] = sum / win;
        const add = Math.min(h - 1, y + r + 1), sub = Math.max(0, y - r);
        sum += tmp[(add * w + x) * 3 + c] - tmp[(sub * w + x) * 3 + c];
      }
    }
    return out;
  }

  // cor de fundo estimada: mediana da moldura da foto
  _borderBg() {
    const { w, h } = this; const lab = this.sm;
    const L = [], A = [], B = [];
    const t = Math.max(2, Math.round(Math.min(w, h) * 0.01));
    const push = (x, y) => { const i = (y * w + x) * 3; L.push(lab[i]); A.push(lab[i + 1]); B.push(lab[i + 2]); };
    for (let x = 0; x < w; x += 2) for (let k = 0; k < t; k++) { push(x, k); push(x, h - 1 - k); }
    for (let y = 0; y < h; y += 2) for (let k = 0; k < t; k++) { push(k, y); push(w - 1 - k, y); }
    const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    return [med(L), med(A), med(B)];
  }

  autoCut(tol = this.tol) {
    this.tol = tol;
    const { w, h } = this;
    const lab = this.sm;
    const n = w * h;
    const bg = this.bgPick || this._borderBg();
    const dist = (i, j) => {
      const a = lab[i] - lab[j], b = lab[i + 1] - lab[j + 1], c = lab[i + 2] - lab[j + 2];
      return Math.sqrt(a * a + b * b + c * c);
    };
    const dG = (i) => {
      const a = lab[i] - bg[0], b = lab[i + 1] - bg[1], c = lab[i + 2] - bg[2];
      return Math.sqrt(a * a + b * b + c * c);
    };
    const isBg = new Uint8Array(n);
    const queue = new Int32Array(n);
    const ref = new Float32Array(n * 3);       // cor de referência "que vai andando" junto com o recorte
    let qh = 0, qt = 0;
    const seed = (p) => {
      if (isBg[p]) return;
      if (dG(p * 3) <= tol * 1.5) { isBg[p] = 1; queue[qt++] = p; ref[p * 3] = bg[0]; ref[p * 3 + 1] = bg[1]; ref[p * 3 + 2] = bg[2]; }
    };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    const direct = tol * 0.45;          // quase igualzinho ao fundo: tira direto
    const loose = tol * 2.4;            // limite de quanto o fundo pode variar (sombras, degradês)
    const T = 2.5 + tol * 0.2;          // quanto cada pixel pode se afastar da referência local
    const ALPHA = 0.1;
    while (qh < qt) {
      const p = queue[qh++];
      const x = p % w, y = (p / w) | 0;
      const rL = ref[p * 3], rA = ref[p * 3 + 1], rB = ref[p * 3 + 2];
      const tryN = (q) => {
        if (isBg[q]) return;
        const i = q * 3;
        const g = dG(i);
        const d = Math.hypot(lab[i] - rL, lab[i + 1] - rA, lab[i + 2] - rB);
        if (g <= direct || (g <= loose && d <= T)) {
          isBg[q] = 1; queue[qt++] = q;
          ref[i] = rL + (lab[i] - rL) * ALPHA; ref[i + 1] = rA + (lab[i + 1] - rA) * ALPHA; ref[i + 2] = rB + (lab[i + 2] - rB) * ALPHA;
        }
      };
      if (x > 0) tryN(p - 1);
      if (x < w - 1) tryN(p + 1);
      if (y > 0) tryN(p - w);
      if (y < h - 1) tryN(p + w);
    }

    this._finish(isBg);
  }

  _finish(isBg) {
    const { w, h } = this;
    const n = w * h;
    const queue = new Int32Array(n);
    let qh = 0, qt = 0;
    // tira "sujeirinhas" soltas (mantém pedaços grandes: ex. os dois pés do sapato)
    const comp = new Int32Array(n);
    const sizes = [0], onBorder = [false];
    let nc = 0;
    for (let s = 0; s < n; s++) {
      if (isBg[s] || comp[s]) continue;
      nc++; let size = 0, touch = false; qh = 0; qt = 0;
      queue[qt++] = s; comp[s] = nc;
      while (qh < qt) {
        const p = queue[qh++]; size++;
        const x = p % w, y = (p / w) | 0;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touch = true;
        const nb = [];
        if (x > 0) nb.push(p - 1);
        if (x < w - 1) nb.push(p + 1);
        if (y > 0) nb.push(p - w);
        if (y < h - 1) nb.push(p + w);
        for (const q of nb) if (!isBg[q] && !comp[q]) { comp[q] = nc; queue[qt++] = q; }
      }
      sizes.push(size); onBorder.push(touch);
    }
    let biggest = 0; for (const z of sizes) if (z > biggest) biggest = z;
    const minKeep = Math.max(150, biggest * 0.04);
    let bgCount = 0; for (let i = 0; i < n; i++) bgCount += isBg[i];
    this.stats = { bgCount, nc, biggest, minKeep, n };
    const fg = new Uint8Array(n);
    // sobras nos cantos da foto (vinheta/sombra) saem; peças grandes encostadas na borda ficam
    const keepComp = sizes.map((z, c) => c > 0 && z >= minKeep && !(onBorder[c] && z < biggest * 0.18));
    for (let i = 0; i < n; i++) fg[i] = (!isBg[i] && keepComp[comp[i]]) ? 1 : 0;

    // 1px de erosão (tira o "halo" do fundo) + suavização da borda
    const er = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!fg[p]) continue;
      if (x > 0 && !fg[p - 1] || x < w - 1 && !fg[p + 1] || y > 0 && !fg[p - w] || y < h - 1 && !fg[p + w]) continue;
      er[p] = 1;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        s += er[yy * w + xx]; c++;
      }
      this.auto[y * w + x] = Math.round(255 * s / c);
    }
    this.alpha.set(this.auto);
    this.undoStack = [];
    this._paintAll();
  }


  _kmeans(pts, K, share) {
    if (!pts.length) return [];
    const cen = [pts[(pts.length / 2) | 0].slice()];
    while (cen.length < K) {
      let best = null, bd = -1;
      for (let i = 0; i < pts.length; i += 5) {
        let dmin = 1e9;
        for (const c of cen) { const d = Math.hypot(pts[i][0] - c[0], pts[i][1] - c[1], pts[i][2] - c[2]); if (d < dmin) dmin = d; }
        if (dmin > bd) { bd = dmin; best = pts[i]; }
      }
      if (bd < 5) break;
      cen.push(best.slice());
    }
    for (let it = 0; it < 6; it++) {
      const acc = cen.map(() => [0, 0, 0, 0]);
      for (const q of pts) {
        let bi = 0, bd = 1e9;
        for (let k = 0; k < cen.length; k++) { const d = Math.hypot(q[0] - cen[k][0], q[1] - cen[k][1], q[2] - cen[k][2]); if (d < bd) { bd = d; bi = k; } }
        acc[bi][0] += q[0]; acc[bi][1] += q[1]; acc[bi][2] += q[2]; acc[bi][3]++;
      }
      acc.forEach((a, k) => { if (a[3]) { cen[k] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; cen[k].n = a[3]; } });
    }
    return cen.filter(c => (c.n || 0) >= pts.length * share);
  }

  // Plano B: compara cada pixel com as cores do fundo (bordas) e da peça (centro da foto)
  modelCut() {
    const { w, h } = this; const lab = this.sm; const n = w * h;
    const bgPts = [], fgPts = [];
    const t = Math.max(3, Math.round(Math.min(w, h) * 0.02));
    for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
      const edge = x < t || y < t || x >= w - t || y >= h - t;
      const mid = x > w * 0.3 && x < w * 0.7 && y > h * 0.3 && y < h * 0.7;
      const i = (y * w + x) * 3;
      if (edge) bgPts.push([lab[i], lab[i + 1], lab[i + 2]]);
      else if (mid) fgPts.push([lab[i], lab[i + 1], lab[i + 2]]);
    }
    const bgC = this._kmeans(bgPts, 3, 0.06);
    if (!bgC.length) return false;
    const fgRaw = fgPts.filter(q => Math.min(...bgC.map(c => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]))) > 4);
    if (fgRaw.length < Math.max(100, fgPts.length * 0.1)) return false;
    const fgC = this._kmeans(fgRaw, 4, 0.05);
    if (!fgC.length) return false;
    const isBg = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
      const i = p * 3;
      let db = 1e9, df = 1e9;
      for (const c of bgC) { const d = Math.hypot(lab[i] - c[0], lab[i + 1] - c[1], lab[i + 2] - c[2]); if (d < db) db = d; }
      for (const c of fgC) { const d = Math.hypot(lab[i] - c[0], lab[i + 1] - c[1], lab[i + 2] - c[2]); if (d < df) df = d; }
      isBg[p] = db <= df ? 1 : 0;
    }
    this._finish(isBg);
    return true;
  }

  setBgFromPoint(x, y) {
    x = Math.max(0, Math.min(this.w - 1, Math.round(x)));
    y = Math.max(0, Math.min(this.h - 1, Math.round(y)));
    // média 5x5 em volta do toque
    let L = 0, A = 0, B = 0, c = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h) continue;
      const i = (yy * this.w + xx) * 3;
      L += this.sm[i]; A += this.sm[i + 1]; B += this.sm[i + 2]; c++;
    }
    this.bgPick = [L / c, A / c, B / c];
    this.autoCut(this.tol);
  }

  resetAuto() { this.bgPick = null; this.autoCut(this.tol); }

  // ---------- pincel ----------
  snapshot() {
    this.undoStack.push(new Uint8ClampedArray(this.alpha));
    if (this.undoStack.length > 12) this.undoStack.shift();
  }
  undo() {
    const s = this.undoStack.pop();
    if (!s) return false;
    this.alpha.set(s); this._paintAll(); return true;
  }
  brush(x, y, r, mode) {
    const { w, h, alpha } = this;
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r));
    const soft = Math.max(1, r * 0.35);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const d = Math.hypot(xx - x, yy - y);
      if (d > r) continue;
      const s = Math.min(1, (r - d) / soft);
      const i = yy * w + xx;
      if (mode === 'erase') alpha[i] = Math.round(alpha[i] * (1 - s));
      else alpha[i] = Math.max(alpha[i], Math.round(255 * s));
    }
    this._paintRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }

  // ---------- desenho ----------
  _paintRect(x, y, ww, hh) {
    const o = this.out.data, s = this.src.data, a = this.alpha;
    for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + ww; xx++) {
      const i = yy * this.w + xx;
      o[i * 4] = s[i * 4]; o[i * 4 + 1] = s[i * 4 + 1]; o[i * 4 + 2] = s[i * 4 + 2]; o[i * 4 + 3] = a[i];
    }
    this.offCtx.putImageData(this.out, 0, 0, x, y, ww, hh);
    this._compose();
  }
  _paintAll() { this._paintRect(0, 0, this.w, this.h); }
  _compose() {
    const c = this.vctx;
    const { w, h } = this;
    c.clearRect(0, 0, w, h);
    // xadrez rosinha para enxergar o recorte
    const t = Math.max(12, Math.round(Math.max(w, h) / 40));
    for (let yy = 0; yy < h; yy += t) for (let xx = 0; xx < w; xx += t) {
      c.fillStyle = ((xx / t + yy / t) & 1) ? '#ffe3f1' : '#fff6fb';
      c.fillRect(xx, yy, t, t);
    }
    c.drawImage(this.off, 0, 0);
  }

  // ---------- saída ----------
  hasContent() {
    let n = 0; for (let i = 0; i < this.alpha.length; i += 7) if (this.alpha[i] > 100) n++;
    return n > 40;
  }

  exportCanvas() {
    const { w, h, alpha } = this;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const sc = Math.min(1, MAX_OUT / Math.max(cw, ch));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cw * sc)); out.height = Math.max(1, Math.round(ch * sc));
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.off, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return out;
  }

  // ---------- IA opcional (precisa de internet) ----------
  async applyAI() {
    const mod = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm');
    const rm = mod.removeBackground || (mod.default && mod.default.removeBackground) || mod.default;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = this.w; srcCanvas.height = this.h;
    srcCanvas.getContext('2d').putImageData(this.src, 0, 0);
    const blob = await new Promise(r => srcCanvas.toBlob(r, 'image/png'));
    const result = await rm(blob, { output: { format: 'image/png' } });
    const bmp = await createImageBitmap(result);
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0, this.w, this.h);
    const d = cx.getImageData(0, 0, this.w, this.h).data;
    this.snapshot();
    for (let i = 0; i < this.alpha.length; i++) this.alpha[i] = d[i * 4 + 3];
    this._paintAll();
  }
}

// ---------- cor da peça ----------
export function analyzeColor(canvas) {
  const w = canvas.width, h = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const buckets = new Map();
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 12000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 200) continue;
    const key = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2];
    buckets.set(key, b);
  }
  if (!buckets.size) return { hex: '#cccccc', group: 'coloridas', nome: 'cinza' };
  // une baldes vizinhos para achar a cor dominante de verdade
  const arr = [...buckets.entries()];
  let best = null, bestScore = -1;
  for (const [k, b] of arr) {
    const r = k >> 8, g = (k >> 4) & 15, bl = k & 15;
    let score = 0;
    for (const [k2, b2] of arr) {
      const r2 = k2 >> 8, g2 = (k2 >> 4) & 15, bl2 = k2 & 15;
      if (Math.abs(r - r2) <= 1 && Math.abs(g - g2) <= 1 && Math.abs(bl - bl2) <= 1) score += b2.n;
    }
    if (score > bestScore) { bestScore = score; best = b; }
  }
  const R = Math.round(best.r / best.n), G = Math.round(best.g / best.n), B = Math.round(best.b / best.n);
  const hex = '#' + [R, G, B].map(v => v.toString(16).padStart(2, '0')).join('');
  return { hex, ...classifyColor(R, G, B) };
}

export function classifyColor(r, g, b) {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255;
  const l = (mx + mn) / 2;
  const dlt = mx - mn;
  const s = dlt === 0 ? 0 : dlt / (1 - Math.abs(2 * l - 1));
  let hue = 0;
  if (dlt) {
    const rr = r / 255, gg = g / 255, bb = b / 255;
    if (mx === rr) hue = ((gg - bb) / dlt) % 6;
    else if (mx === gg) hue = (bb - rr) / dlt + 2;
    else hue = (rr - gg) / dlt + 4;
    hue = (hue * 60 + 360) % 360;
  }
  let group = 'coloridas', nome;
  if (l < 0.2 && s < 0.5) { group = 'pretas'; nome = 'preto'; }
  else if (l > 0.84 && s < 0.35) { group = 'brancas'; nome = 'branco'; }
  else if (s < 0.14) nome = l < 0.4 ? 'cinza escuro' : l < 0.7 ? 'cinza' : 'cinza claro';
  else if (hue < 15 || hue >= 345) nome = l > 0.75 ? 'rosa claro' : l < 0.3 ? 'vinho' : 'vermelho';
  else if (hue < 40) nome = l < 0.35 ? 'marrom' : s < 0.45 && l > 0.6 ? 'bege' : 'laranja';
  else if (hue < 65) nome = l > 0.7 ? 'creme' : 'amarelo';
  else if (hue < 160) nome = 'verde';
  else if (hue < 200) nome = 'turquesa';
  else if (hue < 255) nome = l < 0.3 ? 'azul marinho' : s < 0.5 && l < 0.6 ? 'jeans' : 'azul';
  else if (hue < 290) nome = 'roxo';
  else if (hue < 345) nome = l > 0.7 ? 'rosa claro' : 'rosa';
  if (nome === 'cinza claro' && l > 0.78) { group = 'brancas'; }
  return { group, nome };
}
