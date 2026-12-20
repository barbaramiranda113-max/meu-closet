// Avatar 3D paramétrico: gerado a partir das medidas da Barbara.
import * as THREE from '../vendor/three.module.min.js';
import { catById, DEFAULT_PROFILE } from './data.js';

const TAU = Math.PI * 2;
const CLOTHES_RE = /shirt|top|blouse|pant|jean|trouser|short|skirt|dress|jacket|coat|hoodie|sweater|shoe|boot|sneaker|footwear|cloth|outfit|bottom|sock|bra|underwear|garment|wear|look|camisa|calca|saia|vestido|sapato|tenis/i;
const SHOES_RE = /shoe|boot|sneaker|footwear|sock|sapato|tenis/i;
const EXCL_FIT_RE = /hair|lash|brow|eye|teeth|tongue|cabelo/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// círculo de medida (cm) -> meia-largura e meia-profundidade de uma elipse
function ellipseFromCirc(C, ratio) {
  const R = C / TAU;
  const a = R / Math.sqrt((1 + ratio * ratio) / 2);
  return [a, a * ratio];
}

// interpola uma lista de estações [y, a, b] (y crescente)
function stationFn(st) {
  return (y) => {
    if (y <= st[0][0]) return [st[0][1], st[0][2]];
    for (let i = 0; i < st.length - 1; i++) {
      const [y0, a0, b0] = st[i], [y1, a1, b1] = st[i + 1];
      if (y <= y1) { const t = smooth((y - y0) / (y1 - y0)); return [lerp(a0, a1, t), lerp(b0, b1, t)]; }
    }
    const l = st[st.length - 1]; return [l[1], l[2]];
  };
}
function profileFn(pts) { // [[t, v], ...] t crescente
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const [t0, v0] = pts[i], [t1, v1] = pts[i + 1];
      if (t <= t1) return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
    }
    return pts[pts.length - 1][1];
  };
}

// ---------------------------------------------------------------------------
// Corpo: todas as medidas viram "anéis" (elipses por altura)
// ---------------------------------------------------------------------------
export function computeBody(p) {
  const H = p.altura / 100;
  const k = H / 1.65;
  const yC = clamp(p.entrepernas / 100, 0.38 * H, 0.54 * H);
  const yAnkle = 0.045 * H;
  const yHip = yC + 0.06 * H;
  const yW = Math.max(0.62 * H, yHip + 0.07 * k);
  const yB = Math.max(0.72 * H, yW + 0.07 * k);
  const yS = 0.805 * H;
  const yN = 0.835 * H;
  const yChin = 0.867 * H;
  const shoulderW = p.ombros / 100;

  const hip = ellipseFromCirc(p.quadril / 100, 0.72);
  const waist = ellipseFromCirc(p.cintura / 100, 0.66);
  const bust = ellipseFromCirc(p.busto / 100, 0.74);
  const neckR = (p.pescoco / 100) / TAU;

  const torsoSt = [
    [yC - 0.02, hip[0] * 0.99, hip[1] * 0.97],
    [yHip, hip[0], hip[1]],
    [yW, waist[0], waist[1]],
    [yB, bust[0], bust[1]],
    [yS, Math.max(shoulderW / 2 * 0.80, bust[0] * 0.92), bust[1] * 0.86],
    [yS + 0.018 * k, shoulderW / 2 * 0.58, 0.075 * k],
    [yN - 0.010 * k, neckR * 1.55, neckR * 1.35],
    [yN + 0.004, neckR, neckR * 0.96],
    [yChin - 0.004, neckR * 0.93, neckR * 0.92],
  ];
  const torsoAB = stationFn(torsoSt);

  // pernas
  const rt = (p.coxa / 100) / TAU;
  const legLen = yC - yAnkle;
  const legR = profileFn([[0, 1.0], [0.22, 0.93], [0.42, 0.64], [0.68, 0.70], [0.88, 0.46], [1, 0.38]]);
  const lx0 = Math.max(rt * 1.04, hip[0] * 0.52);
  const leg = (y) => {
    const t = clamp((yC - y) / legLen, 0, 1);
    return { cx: lx0 * (1 - 0.2 * t), r: rt * legR(t) };
  };

  // braços (plano XY, levemente abertos)
  const AO = p._arm;
  const rS = AO ? AO.rS : ((p.braco / 100) / TAU) * 1.08;
  const th1 = 11 * Math.PI / 180, th2 = 7 * Math.PI / 180;
  const Lu = 0.188 * H, Lf = 0.15 * H;
  const P0 = AO ? AO.P0.slice() : [shoulderW / 2 - 0.012, yS - 0.02 * k];
  const P1 = AO ? AO.P1.slice() : [P0[0] + Lu * Math.sin(th1), P0[1] - Lu * Math.cos(th1)];
  const P2 = AO ? AO.P2.slice() : [P1[0] + Lf * Math.sin(th2), P1[1] - Lf * Math.cos(th2)];
  const armRprof = profileFn([[0, 1.0], [0.5, 0.82], [1, 0.52]]);
  const arm = (y) => {
    let cx, t;
    if (y >= P1[1]) { const s = (P0[1] - y) / (P0[1] - P1[1]); cx = lerp(P0[0], P1[0], s); t = 0.5 * s; }
    else { const s = (P1[1] - y) / (P1[1] - P2[1]); cx = lerp(P1[0], P2[0], s); t = 0.5 + 0.5 * s; }
    return { cx, r: rS * armRprof(clamp(t, 0, 1)) };
  };

  const headH = H - yChin;
  const Hh = headH * 1.12;
  const hBot = yChin - 0.006, hTop = hBot + Hh;
  const head = {
    cx: 0, cy: (hBot + hTop) / 2, cz: 0.010 * k,
    ra: 0.080 * k, rb: Hh / 2, rc: 0.094 * k, yBot: hBot, yTop: hTop, Hh,
  };
  const hW = profileFn([[0, 0.30], [0.08, 0.50], [0.20, 0.80], [0.36, 0.975], [0.55, 1.0], [0.72, 0.965], [0.82, 0.90], [0.90, 0.76], [0.96, 0.50], [0.99, 0.22], [1, 0]]);
  const hD = profileFn([[0, 0.40], [0.08, 0.58], [0.20, 0.82], [0.36, 0.96], [0.55, 1.0], [0.72, 0.98], [0.82, 0.92], [0.90, 0.80], [0.96, 0.54], [0.99, 0.24], [1, 0]]);
  head.shape = (y) => { const t = clamp((y - hBot) / Hh, 0, 1); return { a: head.ra * hW(t), b: head.rc * hD(t) }; };
  head.z = (x, y) => { const s = head.shape(y); const q = 1 - (x / Math.max(s.a, 1e-6)) ** 2; return head.cz + s.b * Math.sqrt(Math.max(0, q)); };

  // elipses ativas numa altura (para o "encaixe" das roupas)
  function ellipsesAt(y, opts = {}) {
    const out = [];
    const e = opts.ease || 0;
    if (y >= yC - 0.02 && y <= yN + 0.01) { const [a, b] = torsoAB(y); out.push({ cx: 0, a: a + e, b: b + e }); }
    if (y >= yAnkle && y <= yC + 0.03 && !opts.noLegs) {
      const l = leg(y);
      let inf = e;
      if (opts.legFlare) inf += opts.legFlare(y);
      out.push({ cx: l.cx, a: l.r + inf, b: l.r + inf * 0.9 }, { cx: -l.cx, a: l.r + inf, b: l.r + inf * 0.9 });
    }
    if (y >= Math.max(P2[1], opts.armMinY ?? -9) && y <= P0[1] + 0.02 && !opts.noArms) {
      const q = arm(Math.min(y, P0[1]));
      out.push({ cx: q.cx, a: q.r + e, b: q.r + e }, { cx: -q.cx, a: q.r + e, b: q.r + e });
    }
    return out;
  }
  function surface(x, y, opts) {
    let z = 0;
    const list = ellipsesAt(y, opts);
    if (opts && opts.cone && y <= yHip) {
      const [ha, hb] = torsoAB(yHip);
      const f = smooth((yHip - y) / Math.max(0.05, yHip - opts.cone.hemY));
      const a = ha + (opts.ease || 0) + opts.cone.flare * f;
      list.push({ cx: 0, a, b: Math.max(hb + (opts.ease || 0), a * 0.74) });
    }
    for (const q of list) {
      const dx = (x - q.cx) / q.a;
      if (Math.abs(dx) < 1) z = Math.max(z, q.b * Math.sqrt(1 - dx * dx));
    }
    return z;
  }

  function extentAt(y, opts = {}) {
    let m = 0;
    for (const q of ellipsesAt(y, opts)) m = Math.max(m, Math.abs(q.cx) + q.a);
    if (opts.cone && y <= yHip) {
      const [ha] = torsoAB(yHip);
      m = Math.max(m, ha + (opts.ease || 0) + opts.cone.flare * smooth((yHip - y) / Math.max(0.05, yHip - opts.cone.hemY)));
    }
    return m;
  }

  return {
    p, H, k, yC, yAnkle, yHip, yW, yB, yS, yN, yChin, shoulderW, hip, waist, bust, neckR,
    torsoAB, leg, arm, P0, P1, P2, rS, head, headH, lx0, rt,
    footLen: clamp(p.calcado * 0.667 / 100, 0.2, 0.31),
    ellipsesAt, surface, extentAt,
  };
}

// ---------------------------------------------------------------------------
// utilidades de malha
// ---------------------------------------------------------------------------
function loft(rings, { segs = 36, a0 = 0, a1 = TAU, capTop = false, capBottom = false } = {}) {
  const pos = [], idx = [];
  const n = rings.length;
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    for (let j = 0; j <= segs; j++) {
      const t0 = r.a0 !== undefined ? r.a0 : a0, t1 = r.a1 !== undefined ? r.a1 : a1;
      const th = t0 + (t1 - t0) * (j / segs);
      pos.push(r.cx + r.a * Math.sin(th), r.y, (r.cz || 0) + r.b * Math.cos(th));
    }
  }
  const row = segs + 1;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) {
    const p00 = i * row + j, p01 = p00 + 1, p10 = p00 + row, p11 = p10 + 1;
    idx.push(p00, p01, p10, p01, p11, p10);
  }
  const addCap = (r, up) => {
    const c = pos.length / 3;
    pos.push(r.cx, r.y, r.cz || 0);
    const base = (up ? n - 1 : 0) * row;
    for (let j = 0; j < segs; j++) up ? idx.push(c, base + j + 1, base + j) : idx.push(c, base + j, base + j + 1);
  };
  if (capTop) addCap(rings[n - 1], true);
  if (capBottom) addCap(rings[0], false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const ringsBetween = (y0, y1, step, fn) => {
  const out = [];
  const n = Math.max(2, Math.ceil((y1 - y0) / step));
  for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n); out.push({ y, ...fn(y) }); }
  return out;
};

function makeGradientTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// engrossa a borda da peça em alguns pixels (fecha as frestinhas nas laterais do avatar)
function thickenAlpha(canvas, px) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let pass = 0; pass < px; pass++) {
    const a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (a[p] >= 200) continue;
      if (a[p - 1] >= 200 || a[p + 1] >= 200 || a[p - w] >= 200 || a[p + w] >= 200) d[p * 4 + 3] = 255;
    }
  }
  // bordas que eram "meio transparentes" viram sólidas
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] >= 110) d[i * 4 + 3] = 255;
  ctx.putImageData(img, 0, 0);
}

// onde a peça começa e termina (em u, 0..1) em cada linha da imagem
function rowExtents(canvas, rows) {
  const w = canvas.width, h = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = new Float32Array(rows * 2);
  const has = new Uint8Array(rows);
  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor(r * h / rows), y1 = Math.max(y0 + 1, Math.floor((r + 1) * h / rows));
    let mn = w, mx = -1;
    for (let y = y0; y < y1; y += 1) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 110) { if (x < mn) mn = x; if (x > mx) mx = x; }
    }
    if (mx >= 0) { out[r * 2] = mn / w; out[r * 2 + 1] = (mx + 1) / w; has[r] = 1; }
  }
  // linhas vazias herdam do vizinho mais perto
  for (let r = 0; r < rows; r++) if (!has[r]) {
    let k = -1;
    for (let d2 = 1; d2 < rows && k < 0; d2++) { if (r - d2 >= 0 && has[r - d2]) k = r - d2; else if (r + d2 < rows && has[r + d2]) k = r + d2; }
    if (k >= 0) { out[r * 2] = out[k * 2]; out[r * 2 + 1] = out[k * 2 + 1]; } else { out[r * 2] = 0; out[r * 2 + 1] = 1; }
  }
  // suaviza (evita a borda "serrilhada" na lateral)
  for (let pass = 0; pass < 3; pass++) {
    const c = out.slice();
    for (let r = 1; r < rows - 1; r++) for (let k = 0; k < 2; k++)
      out[r * 2 + k] = (c[(r - 1) * 2 + k] + c[r * 2 + k] + c[(r + 1) * 2 + k]) / 3;
  }
  return out;
}

// pinta cores "por baixo" dos pixels transparentes para não aparecer borda preta
function padTransparentColors(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const has = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) has[i] = d[i * 4 + 3] > 40 ? 1 : 0;
  for (let pass = 0; pass < 6; pass++) {
    const next = has.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (has[p]) continue;
      let r = 0, g = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx;
        if (has[q]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; c++; }
      }
      if (c) { d[p * 4] = r / c; d[p * 4 + 1] = g / c; d[p * 4 + 2] = b / c; next[p] = 1; }
    }
    has.set(next);
  }
  ctx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------------------
// Vista 3D
// ---------------------------------------------------------------------------
export class AvatarView {
  constructor(container) {
    this.el = container;
    this.profile = null;
    this.outfit = {};         // slot -> item
    this.texCache = new Map();
    this.rotY = -0.35;
    this.vel = 0;
    this.auto = true;
    this.idleT = 0;
    this.zoom = 1;
    this.dirty = true; this._still = 3;
    this.targetRot = null;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.style.touchAction = 'pan-y';
    this.canvas.className = 'avatar-canvas';
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xffc9e3, 1.05);
    const key = new THREE.DirectionalLight(0xfff4ea, 1.25); key.position.set(1.4, 2.4, 2.6);
    const fill = new THREE.DirectionalLight(0xffd9ee, 0.45); fill.position.set(-2, 1.2, 1.5);
    const rim = new THREE.DirectionalLight(0xffffff, 0.5); rim.position.set(0, 2, -3);
    this.scene.add(hemi, key, fill, rim);

    // palquinho
    const stage = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.5, 0.025, 64),
      new THREE.MeshStandardMaterial({ color: 0xffb3d9, roughness: 0.55 }));
    disc.position.y = -0.0125;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.007, 8, 80),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4, metalness: 0.2 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.001;
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.8),
      new THREE.MeshBasicMaterial({ map: makeGradientTexture('rgba(120,40,80,0.35)', 'rgba(120,40,80,0)'), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;
    stage.add(disc, ring, shadow);
    this.scene.add(stage);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this._bindPointer();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this._last = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // ---------- interação ----------
  _bindPointer() {
    const c = this.canvas;
    const pts = new Map();
    let lastX = 0, pinch = 0, dragging = false;
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, e);
      lastX = e.clientX; dragging = true; this.auto = false; this.idleT = 0; this.vel = 0; this.targetRot = null;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
    });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) this.setZoom(this.zoom * d / pinch);
        pinch = d; return;
      }
      const dx = e.clientX - lastX; lastX = e.clientX;
      this.rotY += dx * 0.012; this.vel = dx * 0.012 * 60; this.idleT = 0; this.dirty = true;
    });
    const up = e => { pts.delete(e.pointerId); if (!pts.size) { dragging = false; pinch = 0; } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 1.08 : 0.92)); }, { passive: false });
  }
  setZoom(z) { this.zoom = clamp(z, 0.75, 2.6); this.resize(); }
  setAuto(v) { this.auto = v; this.idleT = 0; }
  turnTo(angle) { this.auto = false; this.targetRot = angle; }

  resize() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 400;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    const H = this.body ? this.body.H : 1.65;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const halfH = H * 0.60 / this.zoom;
    const halfW = 0.55 / this.zoom;
    const dist = Math.max(halfH / Math.tan(fov / 2), halfW / (Math.tan(fov / 2) * this.camera.aspect));
    const focusY = H * (0.5 + 0.40 * smooth((this.zoom - 1.25) / 1.6));
    this.camera.position.set(0, focusY + 0.05, dist);
    this.camera.lookAt(0, focusY, 0);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    if (!this.el.isConnected || this.el.offsetParent === null) { this._last = now; return; }
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    if (this.targetRot != null) {
      let d = this.targetRot - this.rotY; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.rotY += d * Math.min(1, dt * 8);
      if (Math.abs(d) < 0.005) this.targetRot = null;
    } else if (this.auto) this.rotY += dt * 0.55;
    else {
      this.rotY += this.vel * dt; this.vel *= Math.pow(0.04, dt);
      this.idleT += dt;
    }
    this.root.rotation.y = this.rotY;
    const moving = this.auto || this.targetRot != null || Math.abs(this.vel) > 0.01;
    if (moving || this.dirty || this._still-- > 0) {
      if (moving || this.dirty) this._still = 3;
      this.dirty = false;
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ---------- dados ----------
  setProfile(p) { this.profile = { ...p }; if (this.custom) this._normalizeCustom(); this._schedule(); }
  setOutfit(outfit) { this.outfit = { ...outfit }; this._schedule(); }
  _schedule() {
    if (this._pending) return;
    this._pending = true;
    requestAnimationFrame(async () => { this._pending = false; await this.rebuild(); });
  }

  async _texFor(item) {
    const key = item.id + ':' + (item.updatedAt || item.createdAt || 0);
    if (this.texCache.has(key)) return this.texCache.get(key);
    const bmp = await createImageBitmap(item.image);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    padTransparentColors(c);
    thickenAlpha(c, 2);
    const ext = rowExtents(c, 96);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const rows = ext.length / 2;
    const med = (arr) => { const a = [...arr].sort((x, y) => x - y); return a[a.length >> 1]; };
    const tr = []; for (let r = Math.floor(rows * 0.55); r < Math.floor(rows * 0.8); r++) tr.push(r);
    const torso = { l: med(tr.map(r => ext[r * 2])), r: med(tr.map(r => ext[r * 2 + 1])) };
    let upW = 0; for (let r = Math.floor(rows * 0.1); r < Math.floor(rows * 0.35); r++) upW = Math.max(upW, ext[r * 2 + 1] - ext[r * 2]);
    const r = { tex, aspect: c.width / c.height, ext, torso, hasSleeves: upW > (torso.r - torso.l) * 1.3 };
    this.texCache.set(key, r);
    return r;
  }

  async rebuild() {
    if (!this.profile) return;
    this._token = (this._token || 0) + 1;
    const token = this._token;
    const worn = Object.entries(this.outfit).filter(([, it]) => it && it.image);
    const hasSlot = (s) => !!this.outfit[s];
    const g = new THREE.Group();
    let body;
    if (this.custom) {
      this._applyPartVisibility(worn);
      body = computeBody({ ...this._customFit(), _arm: this._armOverride() });
      g.add(this.custom.holder);
      if (this.custom.filler) { this._buildFiller(g, body); this._buildUnderwear(g, body, hasSlot); }
    } else {
      body = computeBody(this.profile);
      this._buildBody(g, body);
      this._buildUnderwear(g, body, hasSlot);
    }
    for (const [slot, item] of worn) {
      const tx = await this._texFor(item);
      if (token !== this._token) return;
      this._buildGarment(g, body, slot, item, tx);
    }
    if (token !== this._token) return;
    this.body = body;
    // troca
    if (this.group) { this.root.remove(this.group); this._dispose(this.group); }
    this.group = g; this.root.add(g);
    if (this.custom) this._customVisible = true;
    this.resize();
  }

  _dispose(obj) {
    const keep = this.custom && this.custom.holder;
    obj.traverse(o => {
      if (keep) { let q = o; while (q) { if (q === keep) return; q = q.parent; } }
      if (o.geometry) o.geometry.dispose();
      if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && !m.map.__keep) { } m.dispose(); }); }
    });
  }

  // ---------- avatar 3D importado (.glb) ----------
  async setCustomModel(buffer, hiddenParts = null) {
    const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    const root = gltf.scene;
    const parts = [];
    root.traverse(o => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.frustumCulled = false;
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.envMapIntensity = 0.6; });
        parts.push(o);
      }
    });
    if (!parts.length) throw new Error('O arquivo não tem nenhum modelo 3D dentro.');
    root.updateMatrixWorld(true);
    const B0 = computeBody({ ...(this.profile || DEFAULT_PROFILE) });
    this._poseArmsDown(root, Math.atan2(B0.P2[0] - B0.P0[0], B0.P0[1] - B0.P2[1]));
    parts.forEach((m, i) => { m.userData.partName = m.name || ('parte ' + (i + 1)); });
    const skin = this._cleanTextures(parts);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    const size = box.getSize(new THREE.Vector3());
    if (!(size.y > 0)) throw new Error('Modelo vazio.');
    const holder = new THREE.Group();
    holder.add(root);
    this.custom = {
      holder, root, parts, baseBox: box, ctr: box.getCenter(new THREE.Vector3()), size,
      hidden: new Set(hiddenParts || []), flip: false, auto: !hiddenParts, skin,
    };
    this._normalizeCustom();
    this._schedule();
    return this.customParts();
  }
  clearCustomModel() {
    if (this.custom) {
      this.custom.holder.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); });
      });
    }
    this.custom = null; this._schedule();
  }
  // modelos de selfie costumam vir de braços abertos (pose em T): abaixa os braços
  _poseArmsDown(root, phi = 0.2) {
    const bones = {};
    root.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/i, '')] = o; });
    const arms = [bones.LeftArm, bones.RightArm].filter(Boolean);
    if (arms.length !== 2) return;
    const hips = bones.Hips || root;
    const hp = new THREE.Vector3(); hips.getWorldPosition(hp);
    const ang = Math.PI / 2 - clamp(phi, 0.05, 0.6); // braço cai até ficar igual ao do molde das roupas
    for (const bone of arms) {
      const bp = new THREE.Vector3(); bone.getWorldPosition(bp);
      const child = bone.children.find(c => c.isBone);
      if (child) { const cp = new THREE.Vector3(); child.getWorldPosition(cp); if (Math.abs(cp.x - bp.x) < Math.abs(cp.y - bp.y)) return; } // já está abaixada
      const side = bp.x > hp.x ? -1 : 1;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * ang);
      const pq = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pq);
      bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
      bone.updateMatrixWorld(true);
    }
    root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.update(); });
  }
  // tira o "risco de barba" pintado no queixo da pele do Avaturn e acha a cor da pele
  _cleanTextures(parts) {
    let skin = null;
    try {
      const body = parts.find(m => /body|corpo/i.test(m.userData.partName) && m.material && m.material.map);
      if (!body) return null;
      const map = body.material.map, img = map.image;
      if (!img || !img.width) return null;
      const W = img.width, H = img.height, sc = W / 1024;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const px = (x, y) => cx.getImageData(Math.round(x * sc), Math.round(y * sc), 1, 1).data;
      // região do queixo (layout padrão do Avaturn): escura => barba pintada
      let lum = 0, n = 0;
      for (let y = 640; y < 760; y += 12) for (let x = 8; x < 36; x += 6) { const d = px(x, y); lum += d[0] * .3 + d[1] * .59 + d[2] * .11; n++; }
      if (W === H && lum / n < 95) {
        const y0 = 560, y1 = 830, x1 = 64;
        const rows = [];
        for (let y = y0; y < y1; y++) {
          let r = 0, g = 0, b = 0, c = 0;
          for (let yy = y - 8; yy <= y + 8; yy += 2) for (let x = 68; x < 80; x += 3) { const d = px(x, yy); r += d[0]; g += d[1]; b += d[2]; c++; }
          rows.push([r / c, g / c, b / c]);
        }
        const out = cx.getImageData(0, Math.round(y0 * sc), Math.round(x1 * sc), Math.round((y1 - y0) * sc));
        for (let yy = 0; yy < out.height; yy++) for (let xx = 0; xx < out.width; xx++) {
          const y = yy / sc, x = xx / sc;
          const t = clamp((x - 44) / 20, 0, 1), edge = clamp((y - 0) / 25, 0, 1) * clamp((y1 - y0 - y) / 25, 0, 1);
          const k = (1 - t) * edge, i = (yy * out.width + xx) * 4, base = rows[Math.min(rows.length - 1, Math.floor(y))];
          for (let c = 0; c < 3; c++) out.data[i + c] = out.data[i + c] * (1 - k) + base[c] * 0.94 * k;
        }
        cx.putImageData(out, 0, Math.round(y0 * sc));
      }
      map.image = cv; map.needsUpdate = true;
      // cor da pele: textura no meio do antebraço
      const pos = body.geometry.attributes.position, uv = body.geometry.attributes.uv;
      if (pos && uv) {
        const v = new THREE.Vector3(); let maxX = 0;
        const get = (i) => body.isSkinnedMesh ? body.getVertexPosition(i, v) : v.fromBufferAttribute(pos, i);
        for (let i = 0; i < pos.count; i += 3) maxX = Math.max(maxX, Math.abs(get(i).x));
        let best = -1, bd = 1e9;
        for (let i = 0; i < pos.count; i++) { const d = Math.abs(Math.abs(get(i).x) - maxX * 0.72); if (d < bd) { bd = d; best = i; } }
        if (best >= 0) {
          const u = uv.getX(best) * W, vv = uv.getY(best) * H;
          const d = cx.getImageData(clamp(Math.round(u) - 5, 0, W - 11), clamp(Math.round(vv) - 5, 0, H - 11), 11, 11).data;
          let r = 0, g = 0, b = 0; const m = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          skin = new THREE.Color().setRGB(r / m / 255, g / m / 255, b / m / 255, THREE.SRGBColorSpace);
        }
      }
    } catch (e) { console.warn('textura', e); }
    return skin;
  }
  _normalizeCustom() {
    const c = this.custom; if (!c) return;
    const hgt = (this.profile ? this.profile.altura : 165) / 100;
    const sc = hgt / c.size.y;
    c.holder.scale.setScalar(sc);
    c.holder.rotation.y = c.flip ? Math.PI : 0;
    const s = c.flip ? -1 : 1;
    c.holder.position.set(-s * c.ctr.x * sc, -c.baseBox.min.y * sc, -s * c.ctr.z * sc);
    c.holder.updateMatrixWorld(true);
    c.fitKey = null;
  }
  customParts() {
    if (!this.custom) return [];
    return this.custom.parts.map(m => ({ name: m.userData.partName, clothes: CLOTHES_RE.test(m.userData.partName), hidden: this.custom.hidden.has(m.userData.partName) }));
  }
  setPartHidden(name, hidden) {
    if (!this.custom) return;
    this.custom.auto = false;
    hidden ? this.custom.hidden.add(name) : this.custom.hidden.delete(name);
    this._schedule();
  }
  flipCustom() { if (!this.custom) return; this.custom.flip = !this.custom.flip; this._normalizeCustom(); this._schedule(); }
  hiddenPartsList() { return this.custom ? [...this.custom.hidden] : []; }
  // O corpo de modelos "com roupa" vem vazado embaixo da roupa. Se isso acontece, a roupa do
  // avatar só some quando você veste algo do closet — e aí um corpo de pele preenche o vazio.
  _applyPartVisibility(worn) {
    const c = this.custom;
    const has = (s) => !!this.outfit[s];
    const coversBody = has('top') || has('bottom') || has('dress') || has('outer');
    c.filler = false;
    const hollow = this._customHollow();
    for (const m of c.parts) {
      const n = m.userData.partName;
      let hide = c.hidden.has(n);
      if (c.auto && CLOTHES_RE.test(n)) {
        if (SHOES_RE.test(n)) { if (has('shoes')) hide = true; }
        else if (coversBody) { hide = true; if (hollow) c.filler = true; }
      }
      m.visible = !hide;
    }
  }
  // vértices posicionados (com a pose) no espaço do holder
  _customVerts(filter) {
    const c = this.custom;
    c.holder.updateMatrixWorld(true);
    const inv = new THREE.Matrix4();
    if (c.holder.parent) { c.holder.parent.updateMatrixWorld(true); inv.copy(c.holder.parent.matrixWorld).invert(); }
    const v = new THREE.Vector3(), out = [];
    for (const m of c.parts) {
      if (!filter(m)) continue;
      const pos = m.geometry.attributes.position; if (!pos) continue;
      if (m.isSkinnedMesh && m.skeleton) m.skeleton.update();
      m.updateMatrixWorld(true);
      const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i);
        v.applyMatrix4(mat); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
      }
      out.push({ arr, idx: m.geometry.index ? m.geometry.index.array : null, n: pos.count, mesh: m });
    }
    return out;
  }
  _customHollow() {
    const c = this.custom;
    if (c.hollow !== undefined && c.hollowKey === c.holder.scale.x + '|' + c.flip) return c.hollow;
    const ref = computeBody({ ...this.profile });
    const ms = this._customVerts(m => !CLOTHES_RE.test(m.userData.partName) && !EXCL_FIT_RE.test(m.userData.partName));
    // corpo inteiro = triângulos cruzando a altura da cintura perto do centro; vazado = quase nenhum
    let torso = 0;
    for (const y of [ref.yW, ref.yB, (ref.yW + ref.yHip) / 2]) for (const m of ms) {
      const tri = (a, b, c2) => {
        const A = m.arr, ya = A[a * 3 + 1] - y, yb = A[b * 3 + 1] - y, yc = A[c2 * 3 + 1] - y;
        if ((ya > 0 && yb > 0 && yc > 0) || (ya < 0 && yb < 0 && yc < 0)) return;
        const cxm = (A[a * 3] + A[b * 3] + A[c2 * 3]) / 3;
        if (Math.abs(cxm) < 0.07 * ref.k) torso++;
      };
      if (m.idx) for (let i = 0; i < m.idx.length; i += 3) tri(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
      else for (let i = 0; i + 2 < m.n; i += 3) tri(i, i + 1, i + 2);
    }
    c.hollow = torso < 12; c.hollowKey = c.holder.scale.x + '|' + c.flip;
    return c.hollow;
  }
  // lê as medidas do modelo e ajusta o "molde" das roupas
  _customFit() {
    const c = this.custom, p = this.profile;
    const key = c.parts.map(m => m.visible ? 1 : 0).join('') + '|' + p.altura + '|' + c.flip + '|' + p.busto + p.cintura + p.quadril + p.ombros + '|' + c.filler;
    if (c.fitKey === key && c.fitOut) return c.fitOut;
    const ref = computeBody({ ...p });
    const hollow = this._customHollow();
    // em corpo vazado a roupa do próprio avatar é quem tem as medidas
    const meshes = this._customVerts(m => {
      const n = m.userData.partName;
      if (EXCL_FIT_RE.test(n) || SHOES_RE.test(n)) return false;
      if (hollow) return /body|corpo|look|dress|top|shirt|cloth/i.test(n) && !/glass/i.test(n);
      return m.visible;
    });
    // corta o corpo numa altura y e devolve largura/profundidade do tronco (parte central)
    const slice = (y) => {
      const xs = [], zs = [];
      const tri = (a, b, c2, arr) => {
        const ya = arr[a * 3 + 1] - y, yb = arr[b * 3 + 1] - y, yc = arr[c2 * 3 + 1] - y;
        if ((ya > 0 && yb > 0 && yc > 0) || (ya < 0 && yb < 0 && yc < 0)) return;
        const edge = (i, j, yi, yj) => {
          if ((yi > 0) === (yj > 0) && yi !== 0 && yj !== 0) return;
          const t = yi === yj ? 0.5 : yi / (yi - yj);
          xs.push(arr[i * 3] + (arr[j * 3] - arr[i * 3]) * t); zs.push(arr[i * 3 + 2] + (arr[j * 3 + 2] - arr[i * 3 + 2]) * t);
        };
        edge(a, b, ya, yb); edge(b, c2, yb, yc); edge(c2, a, yc, ya);
      };
      for (const m of meshes) {
        if (m.idx) for (let i = 0; i < m.idx.length; i += 3) tri(m.idx[i], m.idx[i + 1], m.idx[i + 2], m.arr);
        else for (let i = 0; i + 2 < m.n; i += 3) tri(i, i + 1, i + 2, m.arr);
      }
      if (!xs.length) return null;
      const order = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]);
      const gap = 0.035 * ref.k;
      const groups = []; let cur = [order[0]];
      for (let q = 1; q < order.length; q++) {
        if (xs[order[q]] - xs[order[q - 1]] > gap) { groups.push(cur); cur = []; }
        cur.push(order[q]);
      }
      groups.push(cur);
      let pick = groups[0], bd = 1e9;
      for (const g of groups) { const lo = xs[g[0]], hi = xs[g[g.length - 1]]; const d = lo <= 0 && hi >= 0 ? 0 : Math.min(Math.abs(lo), Math.abs(hi)); if (d < bd || (d === bd && g.length > pick.length)) { bd = d; pick = g; } }
      let z0 = 1e9, z1 = -1e9;
      for (const i of pick) { z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]); }
      return { w: xs[pick[pick.length - 1]] - xs[pick[0]], d: z1 - z0 };
    };
    // se o braço encostar no tronco, a largura sai exagerada: limita pela profundidade
    const circ = (s, ratio) => { if (!s) return null; s = { w: Math.min(s.w, s.d / ratio), d: s.d }; const a = s.w / 2, b = Math.max(s.d / 2, a * 0.35); return 100 * Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); };
    const cl = (val, base, lo, hi) => val == null ? base : clamp(val, base * lo, base * hi);
    const out = { ...p };
    out.busto = cl(circ(slice(ref.yB), 0.74), p.busto, 0.75, 1.3);
    out.cintura = cl(circ(slice(ref.yW), 0.66), p.cintura, 0.75, 1.35);
    out.quadril = cl(circ(slice(ref.yHip), 0.72), p.quadril, 0.8, 1.3);
    const sh = slice(ref.yS - 0.015 * ref.k);
    if (sh) out.ombros = clamp(sh.w * 100, p.ombros * 0.8, p.ombros * 1.2);
    c.fit = { busto: Math.round(out.busto), cintura: Math.round(out.cintura), quadril: Math.round(out.quadril), ombros: Math.round(out.ombros) };
    c.fitKey = key; c.fitOut = out;
    return out;
  }
  // braço de verdade do avatar importado (esqueleto): mangas e ombros das roupas seguem ele
  _armOverride() {
    const c = this.custom, p = this.profile;
    const key = c.parts.map(m => m.visible ? 1 : 0).join('') + '|' + p.altura + '|' + c.flip;
    if (c.armKey === key) return c.armOut;
    c.armKey = key; c.armOut = null;
    try {
      const bones = {};
      c.root.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/i, '')] = o; });
      const names = ['Arm', 'ForeArm', 'Hand'];
      if (!names.every(n => bones['Left' + n] && bones['Right' + n])) return null;
      c.holder.updateMatrixWorld(true);
      const inv = new THREE.Matrix4();
      if (c.holder.parent) { c.holder.parent.updateMatrixWorld(true); inv.copy(c.holder.parent.matrixWorld).invert(); }
      const pt = (b) => { const v = new THREE.Vector3(); b.getWorldPosition(v); return v.applyMatrix4(inv); };
      const P = names.map(n => {
        const a = pt(bones['Left' + n]), b = pt(bones['Right' + n]);
        return [(Math.abs(a.x) + Math.abs(b.x)) / 2, (a.y + b.y) / 2];
      });
      const ref = computeBody({ ...p });
      const k = ref.k;
      if (!(P[0][1] > P[1][1] && P[1][1] > P[2][1])) return null;
      // raio médio do antebraço (do corpo do modelo, que nunca é vazado ali)
      const body = this._customVerts(m => /body|corpo/i.test(m.userData.partName) && !CLOTHES_RE.test(m.userData.partName));
      const rs = [];
      const a = P[1], b = P[2], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      for (const m of body) for (let i = 0; i < m.n; i++) {
        const x = Math.abs(m.arr[i * 3]), y = m.arr[i * 3 + 1];
        const t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2;
        if (t < 0.35 || t > 0.65) continue;
        const d = Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t));
        if (d < 0.1 * k) rs.push(d);
      }
      let rSv = ((p.braco / 100) / TAU) * 1.08;
      if (rs.length > 20) { rs.sort((u, v) => u - v); rSv = clamp(rs[Math.floor(rs.length * 0.9)] / 0.69, 0.03 * k, 0.062 * k); }
      c.armOut = { P0: [P[0][0], P[0][1]], P1: [P[1][0], P[1][1]], P2: [P[2][0], P[2][1]], rS: rSv };
    } catch (e) { console.warn('braço medido', e); }
    return c.armOut;
  }
  // corpo de pele que preenche o vazio quando a roupa do avatar sai
  _buildFiller(g, B) {
    const c = this.custom, k = B.k;
    const col = c.skin || new THREE.Color(this.profile.pele);
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0 });
    const body = this._customVerts(m => !CLOTHES_RE.test(m.userData.partName) && !EXCL_FIT_RE.test(m.userData.partName) && /body|corpo/i.test(m.userData.partName));
    // topo das pernas e começo dos braços do próprio modelo
    let legTop = 0, cuff = [null, null], cd = [1e9, 1e9];
    for (const m of body) for (let i = 0; i < m.n; i++) {
      const x = m.arr[i * 3], y = m.arr[i * 3 + 1], z = m.arr[i * 3 + 2];
      if (Math.abs(x) < 0.2 * k && y < B.yHip) legTop = Math.max(legTop, y);
      if (y > B.yHip && Math.abs(x) > 0.1 * k) {
        const si = x > 0 ? 0 : 1, dx = Math.abs(x) - B.P0[0], dy = y - B.P0[1];
        const d = dx * dx + dy * dy;
        if (d < cd[si]) { cd[si] = d; cuff[si] = new THREE.Vector3(x, y, z); }
      }
    }
    const sx = (x, y, z) => new THREE.Vector3(x, y, z);
    const seg = (a, b, ra, rb) => {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, 20, 1, false), mat);
      cyl.position.copy(a).addScaledVector(d, 0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      g.add(cyl);
    };
    // tronco: do meio das coxas até a base do pescoço
    const torso = new THREE.Mesh(loft(ringsBetween(B.yC - 0.02, B.yN - 0.006 * k, 0.018 * k, y => {
      const [a, b] = B.torsoAB(y); return { cx: 0, a: a * 0.985, b: b * 0.985 };
    }), { segs: 40, capBottom: true, capTop: true }), mat);
    g.add(torso);
    // coxas
    const top = Math.max(legTop - 0.03 * k, B.yAnkle + 0.1);
    for (const s of [1, -1]) {
      const leg = new THREE.Mesh(loft(ringsBetween(top, B.yC + 0.03, 0.03 * k, y => {
        const l = B.leg(y); return { cx: s * l.cx, a: l.r * 0.97, b: l.r * 0.93 };
      }), { segs: 24, capBottom: true, capTop: true }), mat);
      g.add(leg);
    }
    // ombros e braços até onde começa o braço do modelo
    for (let si = 0; si < 2; si++) {
      const s = si === 0 ? 1 : -1;
      const sh = sx(s * B.P0[0], B.P0[1] - 0.004, 0);
      const sph = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), mat);
      sph.scale.setScalar(B.rS * 0.5); sph.position.copy(sh).add(new THREE.Vector3(0, -0.025 * k, 0)); g.add(sph);
      if (cuff[si]) seg(sh, cuff[si].clone().multiplyScalar(0.985), B.rS * 0.95, 0.034 * k);
    }
  }

  // ---------- corpo ----------
  _buildBody(g, B) {
    const p = B.p, k = B.k;
    const skin = new THREE.MeshPhysicalMaterial({ color: p.pele, roughness: 0.52, metalness: 0, clearcoat: 0.32, clearcoatRoughness: 0.42, emissive: new THREE.Color(p.pele).multiplyScalar(0.08) });
    const skinDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.pele).multiplyScalar(0.9), roughness: 0.8 });

    // tronco + pescoço
    const torso = new THREE.Mesh(loft(ringsBetween(B.yC - 0.02, B.yChin - 0.004, 0.018 * k, y => {
      const [a, b] = B.torsoAB(y); return { cx: 0, a, b };
    }), { segs: 40, capBottom: true, capTop: true }), skin);
    g.add(torso);

    // pernas
    for (const s of [1, -1]) {
      const leg = new THREE.Mesh(loft(ringsBetween(B.yAnkle, B.yC + 0.03, 0.03 * k, y => {
        const l = B.leg(y); return { cx: s * l.cx, a: l.r, b: l.r * 0.95 };
      }), { segs: 24, capBottom: true, capTop: true }), skin);
      g.add(leg);
      // pé
      const lx = s * B.leg(B.yAnkle).cx;
      const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
      foot.scale.set(0.036 * k, 0.03 * k, B.footLen * 0.5);
      foot.position.set(lx, 0.03 * k, B.footLen * 0.5 - 0.055);
      g.add(foot);
      const ankleSph = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);
      ankleSph.scale.setScalar(B.leg(B.yAnkle).r * 1.02); ankleSph.position.set(lx, B.yAnkle, 0);
      g.add(ankleSph);

      // braço
      const arm = new THREE.Mesh(loft(ringsBetween(B.P2[1], B.P0[1], 0.025 * k, y => {
        const q = B.arm(y); return { cx: s * q.cx, a: q.r, b: q.r };
      }), { segs: 20, capBottom: true }), skin);
      g.add(arm);
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), skin);
      shoulder.scale.setScalar(B.rS * 1.04); shoulder.position.set(s * B.P0[0], B.P0[1] - 0.004, 0);
      g.add(shoulder);
      // mão: palma + dedos + polegar (relaxada)
      const hx = s * (B.P2[0] + 0.006), hy = B.P2[1] - 0.026 * k;
      const hand = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), skin);
      palm.scale.set(0.0255 * k, 0.031 * k, 0.0115 * k); hand.add(palm);
      const fl = [0.040, 0.046, 0.043, 0.034];
      for (let i = 0; i < 4; i++) {
        const fx = (-0.0150 + i * 0.0100) * k * s * -1, r = 0.0050 * k;
        const L1 = fl[i] * k * 0.52, L2 = fl[i] * k * 0.46;
        const top = -0.022 * k;
        const f1 = new THREE.Mesh(new THREE.CapsuleGeometry(r, L1, 4, 8), skin);
        f1.position.set(fx, top - L1 / 2 - r * 0.6, 0.002); f1.rotation.x = 0.06; hand.add(f1);
        const f2 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.92, L2, 4, 8), skin);
        f2.position.set(fx, top - L1 - L2 / 2 - r * 0.9, 0.006); f2.rotation.x = 0.28; hand.add(f2);
      }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055 * k, 0.022 * k, 4, 8), skin);
      th.position.set(-s * 0.0215 * k, -0.010 * k, 0.004); th.rotation.z = -s * 0.50; th.rotation.x = 0.12; hand.add(th);
      hand.position.set(hx, hy, 0.003); hand.rotation.z = s * 0.06;
      g.add(hand);
    }

    // cabeça (formato de rosto: queixo mais fino, bochechas, testa)
    const h = B.head;
    const head = new THREE.Mesh(loft(ringsBetween(h.yBot, h.yTop, 0.007 * k, y => {
      const s = h.shape(y); return { cx: 0, cz: h.cz, a: s.a, b: s.b };
    }), { segs: 48, capTop: true, capBottom: true }), skin);
    g.add(head);
    for (const s of [1, -1]) {
      const ey = h.cy - 0.012 * k, sh = h.shape(ey);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skinDark);
      ear.scale.set(0.008 * k, 0.022 * k, 0.015 * k); ear.position.set(s * (sh.a - 0.0005), ey, h.cz - 0.004 * k);
      g.add(ear);
    }
    this._buildFace(g, B);
    this._buildHair(g, B);
    if (p.colar) this._buildNecklace(g, B);
  }

  _buildNecklace(g, B) {
    const k = B.k;
    const dressed = !!(this.outfit.top || this.outfit.dress || this.outfit.outer);
    const off = (dressed ? 0.026 : 0.004) * k;
    const y0 = B.yN - 0.012 * k, dip = 0.085 * k;
    const pts = [];
    const N = 56;
    let pend = null;
    for (let i = 0; i < N; i++) {
      const th = (i / N) * TAU;
      const c = Math.cos(th);
      const y = y0 - dip * Math.pow(Math.max(0, c), 2.2);
      const [ta, tb] = B.torsoAB(Math.min(y, B.yN));
      const rx = ta + off * 0.6 + 0.002, rz = tb + off;
      const pt = new THREE.Vector3(rx * Math.sin(th), y, rz * c);
      pts.push(pt);
      if (i === 0) pend = pt.clone();
    }
    const metal = new THREE.MeshStandardMaterial({ color: 0xe3e7ec, metalness: 0.35, roughness: 0.28 });
    const chain = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 140, 0.0013 * k, 5, true), metal);
    g.add(chain);
    const stone = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0x4cc9c2, roughness: 0.18, metalness: 0.1, emissive: 0x0b3b38 }));
    stone.scale.set(0.0072 * k, 0.0072 * k, 0.0034 * k);
    stone.position.set(0, pend.y - 0.007 * k, pend.z + 0.002 * k);
    stone.rotation.x = -0.25;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0074 * k, 0.0011 * k, 6, 20), metal);
    rim.position.copy(stone.position); rim.rotation.x = -0.25;
    g.add(stone, rim);
  }

  // ---------- rosto: pintado numa textura (olhos, sobrancelhas, nariz, boca) ----------
  _faceTexture(B) {
    const p = B.p, h = B.head, k = B.k;
    const key = [p.pele, p.olhos, p.labios, p.cabelo, p.delineado, p.piercing, p.sardas, k.toFixed(3)].join('|');
    this._faceCache = this._faceCache || new Map();
    if (this._faceCache.has(key)) return this._faceCache.get(key);
    const Wc = 512, S = Wc / (2 * h.ra), Hc = Math.round(h.Hh * S);
    const c = document.createElement('canvas'); c.width = Wc; c.height = Hc;
    const x = c.getContext('2d');
    const X = (m) => Wc * 0.5 + m * S;
    const Y = (yw) => (h.yTop - yw) * S;
    const eyeY = h.cy - 0.004 * k;
    const col = (hex, f = 1, a = 1) => { const q = new THREE.Color(hex).multiplyScalar(f); return `rgba(${Math.round(clamp(q.r, 0, 1) * 255)},${Math.round(clamp(q.g, 0, 1) * 255)},${Math.round(clamp(q.b, 0, 1) * 255)},${a})`; };
    // pele base + luz
    x.fillStyle = p.pele; x.fillRect(0, 0, Wc, Hc);
    let gr = x.createRadialGradient(X(0), Y(eyeY + 0.03 * k), 0, X(0), Y(eyeY + 0.03 * k), 0.09 * k * S);
    gr.addColorStop(0, 'rgba(255,240,225,0.20)'); gr.addColorStop(1, 'rgba(255,240,225,0)');
    x.fillStyle = gr; x.fillRect(0, 0, Wc, Hc);
    // bochechas
    for (const s of [1, -1]) {
      const bx = X(s * 0.046 * k), by = Y(eyeY - 0.026 * k);
      gr = x.createRadialGradient(bx, by, 0, bx, by, 0.028 * k * S);
      gr.addColorStop(0, 'rgba(226,110,110,0.30)'); gr.addColorStop(1, 'rgba(226,110,110,0)');
      x.fillStyle = gr; x.fillRect(bx - 0.03 * k * S, by - 0.03 * k * S, 0.06 * k * S, 0.06 * k * S);
    }
    // sardinhas (discretas)
    if (p.sardas) {
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      x.fillStyle = col(p.pele, 0.62, 0.38);
      for (let i = 0; i < 46; i++) {
        const sx = (rnd() - 0.5) * 0.12 * k, sy = eyeY - 0.040 * k + rnd() * 0.034 * k;
        if (Math.abs(sx) < 0.012 * k && sy < eyeY - 0.026 * k) continue;
        x.beginPath(); x.arc(X(sx), Y(sy), (0.0006 + rnd() * 0.0006) * k * S, 0, TAU); x.fill();
      }
    }
    for (const s of [1, -1]) { // luz nas maçãs do rosto
      const cx2 = X(s * 0.050 * k), cy2 = Y(eyeY - 0.010 * k);
      gr = x.createRadialGradient(cx2, cy2, 0, cx2, cy2, 0.022 * k * S);
      gr.addColorStop(0, 'rgba(255,245,235,0.22)'); gr.addColorStop(1, 'rgba(255,245,235,0)');
      x.fillStyle = gr; x.fillRect(cx2 - 0.024 * k * S, cy2 - 0.024 * k * S, 0.048 * k * S, 0.048 * k * S);
    }
    // nariz
    const nTip = eyeY - 0.043 * k;
    for (const s of [1, -1]) {
      gr = x.createLinearGradient(X(s * 0.004 * k), 0, X(s * 0.016 * k), 0);
      gr.addColorStop(0, col(p.pele, 0.78, 0.0)); gr.addColorStop(1, col(p.pele, 0.78, 0.0));
      x.fillStyle = col(p.pele, 0.7, 0.16);
      x.beginPath(); x.ellipse(X(s * 0.0105 * k), Y(nTip + 0.020 * k), 0.0042 * k * S, 0.017 * k * S, s * -0.05, 0, TAU); x.fill();
    }
    gr = x.createRadialGradient(X(0), Y(nTip + 0.004 * k), 0, X(0), Y(nTip + 0.004 * k), 0.010 * k * S);
    gr.addColorStop(0, 'rgba(255,235,220,0.38)'); gr.addColorStop(1, 'rgba(255,235,220,0)');
    x.fillStyle = gr; x.fillRect(X(-0.012 * k), Y(nTip + 0.016 * k), 0.024 * k * S, 0.024 * k * S);
    x.fillStyle = col(p.pele, 0.42, 0.55);
    for (const s of [1, -1]) { x.beginPath(); x.ellipse(X(s * 0.0072 * k), Y(nTip - 0.003 * k), 0.0033 * k * S, 0.0020 * k * S, s * 0.5, 0, TAU); x.fill(); }
    x.strokeStyle = col(p.pele, 0.58, 0.45); x.lineWidth = 0.0013 * k * S; x.lineCap = 'round';
    for (const s of [1, -1]) { x.beginPath(); x.arc(X(s * 0.0105 * k), Y(nTip + 0.0005 * k), 0.0042 * k * S, s > 0 ? -0.2 : Math.PI - 1.3, s > 0 ? 1.5 : Math.PI + 0.2); x.stroke(); }
    // piercing (narina esquerda da tela)
    if (p.piercing) {
      const px = X(-0.0108 * k), py = Y(nTip - 0.0004 * k), r = 0.0017 * k * S;
      x.fillStyle = '#eef1f4'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(px - r * 0.3, py - r * 0.3, r * 0.38, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(80,80,90,0.55)'; x.lineWidth = 1; x.beginPath(); x.arc(px, py, r, 0, TAU); x.stroke();
    }
    // boca
    const my = eyeY - 0.071 * k, mw = 0.0275 * k;
    const lipU = col(p.labios, 0.9), lipL = col(p.labios, 1.04);
    const P = (mx, yy) => [X(mx * k), Y(my + yy * k)];
    const up = x; up.beginPath();
    let q = P(-mw / k, 0.0003); up.moveTo(q[0], q[1]);
    q = P(-0.013, 0.0078); let q2 = P(-0.0035, 0.0088); let q3 = P(0, 0.0062); up.bezierCurveTo(...P(-0.021, 0.0035), ...q, ...q2); up.quadraticCurveTo(...P(-0.0014, 0.0088), ...q3);
    up.quadraticCurveTo(...P(0.0014, 0.0088), ...P(0.0035, 0.0088)); up.bezierCurveTo(...P(0.013, 0.0078), ...P(0.021, 0.0035), ...P(mw / k, 0.0003));
    up.quadraticCurveTo(...P(0.010, -0.0012), ...P(0, -0.0010)); up.quadraticCurveTo(...P(-0.010, -0.0012), ...P(-mw / k, 0.0003));
    up.closePath(); x.fillStyle = lipU; x.fill();
    x.beginPath(); q = P(-mw / k, 0.0003); x.moveTo(q[0], q[1]);
    x.bezierCurveTo(...P(-0.016, -0.0058), ...P(-0.006, -0.0118), ...P(0, -0.0120));
    x.bezierCurveTo(...P(0.006, -0.0118), ...P(0.016, -0.0058), ...P(mw / k, 0.0003));
    x.quadraticCurveTo(...P(0.010, -0.0012), ...P(0, -0.0010)); x.quadraticCurveTo(...P(-0.010, -0.0012), ...q);
    x.closePath(); x.fillStyle = lipL; x.fill();
    gr = x.createRadialGradient(...P(0.0, -0.0065), 0, ...P(0.0, -0.0065), 0.011 * k * S);
    gr.addColorStop(0, 'rgba(255,255,255,0.62)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.save(); x.translate(0, 0); x.fillStyle = gr; x.fillRect(X(-0.012 * k), Y(my - 0.0020 * k), 0.024 * k * S, 0.016 * k * S); x.restore();
    x.strokeStyle = col(p.labios, 0.55, 0.9); x.lineWidth = 0.0011 * k * S; x.lineCap = 'round';
    x.beginPath(); q = P(-mw / k - 0.0006, 0.0016); x.moveTo(q[0], q[1]); x.quadraticCurveTo(...P(0, -0.0024), ...P(mw / k + 0.0006, 0.0016)); x.stroke();
    // olhos
    const drawEye = (s) => {
      const ex = X(s * 0.0385 * k), ey = Y(eyeY);
      const w = 0.0268 * k * S, hh = 0.0145 * k * S;
      const pth = () => {
        x.beginPath(); x.moveTo(ex - s * w, ey + 0.22 * hh);
        x.bezierCurveTo(ex - s * 0.45 * w, ey - 1.45 * hh, ex + s * 0.40 * w, ey - 1.38 * hh, ex + s * w, ey - 0.34 * hh);
        x.bezierCurveTo(ex + s * 0.45 * w, ey + 1.0 * hh, ex - s * 0.35 * w, ey + 1.05 * hh, ex - s * w, ey + 0.22 * hh);
        x.closePath();
      };
      // sombra nude da pálpebra
      gr = x.createRadialGradient(ex + s * 0.1 * w, ey - 1.7 * hh, 0, ex + s * 0.1 * w, ey - 1.7 * hh, 2.0 * w);
      gr.addColorStop(0, col(p.pele, 0.66, 0.30)); gr.addColorStop(1, col(p.pele, 0.66, 0));
      x.fillStyle = gr; x.fillRect(ex - 2.2 * w, ey - 4 * hh, 4.4 * w, 3.4 * hh);
      x.save(); pth(); x.clip();
      x.fillStyle = '#f7f1ec'; x.fillRect(ex - 2 * w, ey - 2 * hh, 4 * w, 4 * hh);
      const ir = 1.12 * hh, ix = ex + s * 0.02 * w, iy = ey - 0.02 * hh;
      gr = x.createRadialGradient(ix, iy + 0.2 * ir, 0.1 * ir, ix, iy, ir);
      gr.addColorStop(0, col(p.olhos, 2.5)); gr.addColorStop(0.55, col(p.olhos, 1.25)); gr.addColorStop(0.9, col(p.olhos, 0.7)); gr.addColorStop(1, col(p.olhos, 0.28));
      x.fillStyle = gr; x.beginPath(); x.arc(ix, iy, ir, 0, TAU); x.fill();
      x.fillStyle = '#080404'; x.beginPath(); x.arc(ix, iy, 0.46 * ir, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(ix - 0.34 * ir, iy - 0.40 * ir, 0.24 * ir, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.arc(ix + 0.38 * ir, iy + 0.36 * ir, 0.12 * ir, 0, TAU); x.fill();
      gr = x.createLinearGradient(0, ey - 1.4 * hh, 0, ey - 0.1 * hh); gr.addColorStop(0, 'rgba(20,8,6,0.55)'); gr.addColorStop(1, 'rgba(20,8,6,0)');
      x.fillStyle = gr; x.fillRect(ex - 2 * w, ey - 2 * hh, 4 * w, 2 * hh);
      x.restore();
      // vinco da pálpebra
      x.strokeStyle = col(p.pele, 0.5, 0.45); x.lineWidth = 0.0012 * k * S; x.lineCap = 'round';
      x.beginPath(); x.moveTo(ex - s * 0.85 * w, ey - 0.55 * hh); x.bezierCurveTo(ex - s * 0.4 * w, ey - 2.1 * hh, ex + s * 0.4 * w, ey - 2.05 * hh, ex + s * 0.95 * w, ey - 0.85 * hh); x.stroke();
      // linha superior (delineado) + rabinho
      const lw = (p.delineado ? 0.0030 : 0.0020) * k * S;
      x.strokeStyle = '#150c0a'; x.lineWidth = lw; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(ex - s * w, ey + 0.22 * hh);
      x.bezierCurveTo(ex - s * 0.45 * w, ey - 1.45 * hh, ex + s * 0.40 * w, ey - 1.38 * hh, ex + s * w, ey - 0.34 * hh); x.stroke();
      if (p.delineado) {
        x.fillStyle = '#150c0a'; x.beginPath();
        x.moveTo(ex + s * 0.62 * w, ey - 1.12 * hh);
        x.quadraticCurveTo(ex + s * 1.05 * w, ey - 0.82 * hh, ex + s * 1.62 * w, ey - 1.38 * hh);
        x.quadraticCurveTo(ex + s * 1.22 * w, ey - 0.50 * hh, ex + s * w, ey - 0.28 * hh);
        x.closePath(); x.fill();
      }
      // cílios
      x.lineWidth = 0.0009 * k * S;
      x.lineWidth = 0.0013 * k * S;
      for (let i = 0; i < 8; i++) {
        const u = 0.22 + i * 0.10, bx = ex + s * (-w + 2 * w * u), by = ey - 1.32 * hh * Math.sin(Math.PI * Math.min(1, u * 0.95)) + 0.06 * hh;
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + s * 0.22 * hh, by - 0.40 * hh); x.stroke();
      }
      // linha inferior suave
      x.strokeStyle = 'rgba(40,20,16,0.45)'; x.lineWidth = 0.0010 * k * S;
      x.beginPath(); x.moveTo(ex - s * 0.7 * w, ey + 0.62 * hh); x.bezierCurveTo(ex - s * 0.3 * w, ey + 1.0 * hh, ex + s * 0.4 * w, ey + 0.95 * hh, ex + s * 0.9 * w, ey + 0.2 * hh); x.stroke();
    };
    drawEye(1); drawEye(-1);
    // sobrancelhas
    for (const s of [1, -1]) {
      const n = 14, top = [], bot = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const bx = s * (0.0135 + t * 0.052) * k;
        const arch = 0.0295 + 0.0085 * Math.sin(Math.PI * Math.pow(t, 0.85)) - 0.004 * t * t;
        const th = (0.0092 * (1 - t * 0.55) + (t > 0.85 ? -0.003 * (t - 0.85) / 0.15 : 0)) * k;
        const by = eyeY + arch * k;
        top.push([X(bx), Y(by + th / 2)]); bot.push([X(bx), Y(by - th / 2)]);
      }
      x.beginPath(); x.moveTo(...top[0]); for (const t of top) x.lineTo(...t); for (let i = bot.length - 1; i >= 0; i--) x.lineTo(...bot[i]); x.closePath();
      x.fillStyle = col(p.cabelo, 1.1, 0.94); x.shadowColor = col(p.cabelo, 1.1, 0.8); x.shadowBlur = 3; x.fill(); x.shadowBlur = 0;
    }
    // bordas suaves (some na testa/laterais/queixo)
    x.globalCompositeOperation = 'destination-in';
    let m = x.createLinearGradient(0, 0, Wc, 0);
    m.addColorStop(0.0, 'rgba(0,0,0,0)'); m.addColorStop(0.045, 'rgba(0,0,0,0)'); m.addColorStop(0.17, 'rgba(0,0,0,1)');
    m.addColorStop(0.83, 'rgba(0,0,0,1)'); m.addColorStop(0.955, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, Wc, Hc);
    m = x.createLinearGradient(0, 0, 0, Hc);
    m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.10, 'rgba(0,0,0,0)'); m.addColorStop(0.20, 'rgba(0,0,0,1)');
    m.addColorStop(0.93, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, Wc, Hc);
    x.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    this._faceCache.set(key, tex);
    if (this._faceCache.size > 6) this._faceCache.delete(this._faceCache.keys().next().value);
    return tex;
  }

  _buildFace(g, B) {
    const h = B.head, k = B.k;
    const geo = loft(ringsBetween(h.yBot + 0.002, h.yTop - 0.004, 0.006 * k, y => {
      const s = h.shape(y); return { cx: 0, cz: h.cz, a: s.a * 1.0035 + 0.0005, b: s.b * 1.0035 + 0.0005 };
    }), { segs: 44, a0: -1.22, a1: 1.22 });
    const pos = geo.getAttribute('position'), uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = 0.5 + pos.getX(i) / (2 * h.ra);
      uv[i * 2 + 1] = 1 - (h.yTop - pos.getY(i)) / h.Hh;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.MeshPhysicalMaterial({ map: this._faceTexture(B), transparent: true, roughness: 0.52, metalness: 0, clearcoat: 0.32, clearcoatRoughness: 0.42,
      emissive: new THREE.Color(B.p.pele).multiplyScalar(0.07), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    const face = new THREE.Mesh(geo, mat); face.renderOrder = 2;
    g.add(face);
  }

  _buildHair(g, B) {
    const p = B.p, h = B.head, k = B.k;
    const vol = p.cabeloTextura || 0;
    const base = new THREE.Color(p.cabelo);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.34, metalness: 0.10, clearcoat: 0.55, clearcoatRoughness: 0.28, side: THREE.DoubleSide });
    // fios: variação sutil de brilho (dá cara de cabelo, não de plástico)
    const strand = (geo, sheen = 0) => {
      const pos = geo.getAttribute('position'), col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const n = 0.5 + 0.5 * Math.sin(x * 310 + y * 33 + z * 170) * Math.cos(x * 90 - z * 140 + y * 9);
        const f = 0.70 + 0.62 * n + sheen * Math.max(0, Math.sin(y * 22 + 1.2)) * 0.32;
        col[i * 3] = base.r * f + 0.003 + 0.016 * n * n; col[i * 3 + 1] = base.g * f + 0.002 + 0.010 * n * n; col[i * 3 + 2] = base.b * f + 0.002 + 0.006 * n * n;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    };
    const M = (geo, sheen) => new THREE.Mesh(strand(geo, sheen), mat);
    const volAdd = [0, 0.007, 0.020][vol] * k;
    const freq = [0, 55, 38][vol];
    const amp = [0, 0.006, 0.014][vol] * k;

    // topo/lados da cabeça: casco com abertura do rosto e risca no meio
    const phiF = profileFn([[0.28, 1.36], [0.40, 1.31], [0.50, 1.25], [0.60, 1.13], [0.70, 0.93], [0.79, 0.52], [0.855, 0.05], [1, 0.05]]);
    const yLow = h.yBot + 0.28 * h.Hh;
    const shell = M(loft(ringsBetween(yLow, h.yTop + 0.003, 0.006 * k, y => {
      const t = clamp((y - h.yBot) / h.Hh, 0, 1), s = h.shape(y), f = phiF(t);
      const grow = 1.05 + 0.045 * Math.sin(Math.PI * t);
      return { cx: 0, cz: h.cz - 0.002 * k, a: s.a * grow + 0.004 * k + volAdd, b: s.b * grow + 0.004 * k + volAdd, a0: f, a1: TAU - f };
    }), { segs: 44, capTop: true }), 1);
    g.add(shell);
    const nape = M(new THREE.SphereGeometry(1, 28, 20));
    nape.scale.set(h.ra * 1.03 + volAdd, h.rb * 0.66, h.rc * 0.88 + volAdd);
    nape.position.set(0, h.cy - h.rb * 0.42, h.cz - h.rc * 0.36);
    g.add(nape);

    if (p.franja) {
      const bang = M(new THREE.SphereGeometry(1, 28, 16));
      bang.scale.set(h.ra * 1.0, h.rb * 0.26, h.rc * 0.42);
      const by = h.cy + h.rb * 0.62;
      bang.position.set(0, by, h.z(0, by) - h.rc * 0.10);
      bang.rotation.x = -0.35;
      g.add(bang);
    }

    const style = p.cabeloEstilo;
    if (style === 'coque') {
      const bun = M(new THREE.SphereGeometry(1, 24, 18));
      bun.scale.setScalar(0.052 * k * (1 + vol * 0.18));
      bun.position.set(0, h.cy + h.rb * 0.86, h.cz - 0.052 * k);
      g.add(bun);
      return;
    }
    const lenY = {
      curto: null,
      chanel: B.yChin + 0.004,
      ombro: B.yS - 0.03 * k,
      medio: B.yB + 0.02 * k,
      longo: B.yW + 0.03 * k,
    }[p.cabeloComp];

    if (style === 'rabo') {
      const endY = Math.max(B.yS - 0.02 * k, (lenY || B.yS) - 0.02);
      const topY = h.cy + h.rb * 0.50;
      const tail = M(loft(ringsBetween(endY, topY, 0.02, y => {
        const t = (y - endY) / (topY - endY);
        return { cx: Math.sin(y * 30) * 0.003 * vol, cz: h.cz - h.rc * 1.0 - 0.02 * k - (1 - t) * 0.004, a: 0.022 * k * (0.5 + t * 0.7) * (1 + vol * 0.3), b: 0.022 * k * (0.5 + t * 0.7) * (1 + vol * 0.3) };
      }), { segs: 16, capBottom: true }));
      g.add(tail);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.022 * k, 0.005, 8, 18), new THREE.MeshStandardMaterial({ color: 0xff5fa8, roughness: 0.4 }));
      tie.rotation.x = Math.PI / 2; tie.position.set(0, topY - 0.01, h.cz - h.rc * 1.0 - 0.018 * k);
      g.add(tie);
      return;
    }
    if (!lenY) return;
    const yTop = h.cy + 0.01;
    const outv = [0, 0.004, 0.018][vol] * k + volAdd * 0.5;
    // costas: cai da cabeça e abre sobre as costas, ponta levemente arredondada
    const span = yTop - lenY;
    const curtain = M(loft(ringsBetween(lenY, yTop, 0.016, y => {
      const hs = h.shape(Math.max(y, h.yBot));
      const ha = hs.a * 1.08 + 0.006, hb = hs.b * 1.08 + 0.006;
      const [ta, tb] = B.torsoAB(Math.min(y, B.yN));
      const w = smooth((B.yChin + 0.01 - y) / (0.07 * k));
      const endT = clamp((y - lenY) / (0.06 * k), 0, 1);
      const taper = 0.55 + 0.45 * Math.sqrt(endT);
      const a = (lerp(Math.max(ha, 0.03), Math.max(ta * 1.0 + 0.014, 0.085 * k), w) + outv + Math.sin(y * freq) * amp) * taper;
      const b = lerp(hb, tb + 0.024 * k, w) + outv + Math.cos(y * freq * 0.8) * amp;
      const cz = lerp(h.cz - 0.014 * k, -0.004, w);
      return { cx: 0, cz, a, b };
    }), { segs: 30, a0: Math.PI * 0.50, a1: Math.PI * 1.50 }), 1);
    g.add(curtain);

    // mechas da frente: saem das têmporas e caem sobre os ombros (cabelo solto)
    if (style === 'solto' && p.cabeloComp !== 'curto' && p.cabeloComp !== 'chanel') {
      const lockEnd = Math.max(lenY, B.yB - 0.075 * k);
      const tS = 0.70, yS0 = h.yBot + tS * h.Hh;
      const sh0 = h.shape(yS0), th0 = phiF(tS);
      for (const s of [1, -1]) {
        const rings = ringsBetween(lockEnd, yS0, 0.012, y => {
          const t = (y - lockEnd) / (yS0 - lockEnd);
          const w = smooth((yS0 - y) / Math.max(0.05, yS0 - B.yN));
          const [ta, tb] = B.torsoAB(Math.min(y, B.yN));
          const x0 = s * (sh0.a * 1.09 * Math.sin(th0) + 0.003), z0 = h.cz + sh0.b * 1.09 * Math.cos(th0) - 0.004;
          const x1 = s * Math.min(ta * 0.58 + 0.018 * k, 0.098 * k), z1 = tb + 0.030 * k;
          const endT = clamp((y - lockEnd) / (0.05 * k), 0, 1);
          const wid = (0.017 + 0.011 * Math.pow(t, 0.7)) * k * (1 + vol * 0.28) * (0.25 + 0.75 * Math.sqrt(endT));
          return { cx: lerp(x0, x1, w) + Math.sin(y * freq) * amp * 0.6 + s * 0.012 * k * Math.sin(Math.PI * clamp(t, 0, 1)) * 0.6, cz: lerp(z0, z1, w), a: wid, b: 0.0125 * k };
        });
        g.add(M(loft(rings, { segs: 18, capBottom: true }), 1));
      }
    }
  }

  // ---------- roupa de baixo (base) ----------
  _buildUnderwear(g, B, has) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xfff1f6, roughness: 0.7 });
    const dress = has('dress');
    if (!dress && !has('top') && !has('outer')) {
      const bra = new THREE.Mesh(loft(ringsBetween(B.yB - 0.045, B.yB + 0.05, 0.015, y => {
        const [a, b] = B.torsoAB(y); return { cx: 0, a: a + 0.004, b: b + 0.004 };
      }), { segs: 36 }), mat);
      g.add(bra);
    }
    if (!dress && !has('bottom')) {
      const t = new THREE.Mesh(loft(ringsBetween(B.yC - 0.02, B.yHip + 0.01, 0.015, y => {
        const [a, b] = B.torsoAB(y); return { cx: 0, a: a + 0.004, b: b + 0.004 };
      }), { segs: 36, capBottom: false }), mat);
      g.add(t);
      for (const s of [1, -1]) {
        const l = new THREE.Mesh(loft(ringsBetween(B.yC - 0.06, B.yC, 0.015, y => {
          const q = B.leg(y); return { cx: s * q.cx, a: q.r + 0.004, b: q.r * 0.95 + 0.004 };
        }), { segs: 22 }), mat);
        g.add(l);
      }
    }
  }

  // ---------- roupas ----------
  _buildGarment(g, B, slot, item, tx) {
    const cat = catById(item.category);
    const fit = item.fit || cat.fit;
    const len = (item.lenPct ?? cat.len) / 100;
    const k = B.k;

    if (slot === 'shoes') return this._buildShoes(g, B, item, tx);
    if (slot === 'bag') return this._buildBag(g, B, item, tx);

    let topY, hemY, ease, cone = null, legFlare = null;
    const solto = fit === 'solto';
    if (slot === 'top' || slot === 'outer') {
      topY = B.yN - 0.004 + (slot === 'outer' ? 0.004 : 0);
      hemY = lerp(B.yW + 0.01, B.yC - 0.10, len);
      ease = slot === 'outer' ? 0.028 : 0.015;
      if (solto) ease += 0.016;
    } else if (slot === 'dress') {
      topY = B.yN - 0.004;
      hemY = lerp(B.yC - 0.04, B.yAnkle + 0.005, len);
      ease = 0.011 + (solto ? 0.012 : 0);
      if (fit === 'evase') cone = { hemY, flare: 0.075 };
    } else { // bottom
      topY = B.yW + 0.012;
      hemY = lerp(B.yC - 0.04, B.yAnkle + 0.005, len);
      ease = 0.008 + (solto ? 0.012 : 0);
      if (item.category === 'saias') {
        if (fit === 'evase') cone = { hemY, flare: 0.10 };
        else if (fit === 'solto') cone = { hemY, flare: 0.04 };
      } else if (fit === 'evase') {
        const span = Math.max(0.1, B.yC - hemY);
        legFlare = (y) => 0.055 * smooth((B.yC - y) / span);
      }
    }
    const h = topY - hemY;
    const clampTorso = (slot === 'top' || slot === 'outer');
    const wNat = h * tx.aspect;                       // largura natural da peça na altura escolhida
    // mangas: o painel da foto cobre o braço só até onde a manga termina (e não até a barra!)
    const mg = slot === 'bottom' ? 'sem' : (item.mangas || (tx.hasSleeves ? (slot === 'outer' ? 'longa' : 'curta') : 'sem'));
    const tEnd = { sem: 0, curta: 0.3, tres: 0.72, longa: 0.97 }[mg] || 0;
    const yEndSleeve = lerp(B.P0[1], B.P2[1], tEnd);
    const opts = { ease, cone, legFlare, noArms: tEnd === 0, armMinY: yEndSleeve };
    const layer = slot === 'outer' ? 0.003 : 0;
    const rows = tx.ext.length / 2;

    const nx = 56, ny = Math.max(24, Math.round(h / 0.012));
    // meia-largura e faixa de textura de cada linha: a peça se estica até cobrir o corpo
    const rowX = [], rowUL = [], rowUR = [];
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny, y = topY - v * h;
      const f = clamp(v * rows - 0.5, 0, rows - 1), r0 = Math.floor(f), r1 = Math.min(rows - 1, r0 + 1), t = f - r0;
      let uL = lerp(tx.ext[r0 * 2], tx.ext[r1 * 2], t), uR = lerp(tx.ext[r0 * 2 + 1], tx.ext[r1 * 2 + 1], t);
      if (clampTorso) { uL = Math.max(uL, tx.torso.l - 0.015); uR = Math.min(uR, tx.torso.r + 0.015); if (uR < uL) { uL = tx.torso.l; uR = tx.torso.r; } }
      const rowHalf = (uR - uL) * wNat / 2;
      const bodyHalf = B.extentAt(y, opts) * 1.0;
      // vestido/saia rodado: a foto estendida na cama é bem mais aberta do que a peça vestida — a abertura vem do "cone"
      const wideCap = (cone && (slot === 'dress' || item.category === 'saias')) ? bodyHalf + 0.02 : Infinity;
      rowX.push(Math.max(Math.min(rowHalf, wideCap), bodyHalf, 0.01)); rowUL.push(uL); rowUR.push(uR);
    }
    const build = (side) => {
      const pos = [], uv = [], idx = [];
      for (let iy = 0; iy <= ny; iy++) {
        const v = iy / ny, y = topY - v * h;
        const X = rowX[iy];
        for (let ix = 0; ix <= nx; ix++) {
          const u = ix / nx, x = (u - 0.5) * 2 * X;
          const z = B.surface(x, y, opts) + layer;
          pos.push(x, y, side * (z + 0.0012));
          const tu = lerp(rowUL[iy], rowUR[iy], u);
          uv.push(side > 0 ? tu : 1 - tu, 1 - v);
        }
      }
      const row = nx + 1;
      for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
        const a = iy * row + ix, b = a + 1, c = a + row, d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    };
    const mk = (side) => new THREE.Mesh(build(side), new THREE.MeshStandardMaterial({
      map: tx.tex, transparent: false, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 0.85, metalness: 0, alphaToCoverage: true,
      color: side < 0 ? 0xf2f2f2 : 0xffffff,
    }));
    // "forro" da mesma cor por baixo: tampa as frestas laterais e as cavas
    const lin = new THREE.MeshStandardMaterial({ color: new THREE.Color(item.hex || '#cccccc'), roughness: 0.9, side: THREE.DoubleSide });
    const le = ease - 0.004;
    const upper = (y0, y1) => {
      if (y1 - y0 < 0.02) return;
      g.add(new THREE.Mesh(loft(ringsBetween(y0, y1, 0.015, y => {
        let [a, b] = B.torsoAB(Math.min(y, B.yN));
        a += le; b += le;
        if (cone && y < B.yHip) {
          const ca = B.torsoAB(B.yHip)[0] + le + cone.flare * smooth((B.yHip - y) / Math.max(0.05, B.yHip - cone.hemY));
          a = Math.max(a, ca); b = Math.max(b, ca * 0.74);
        }
        return { cx: 0, a, b };
      }), { segs: 36 }), lin));
    };
    if (slot === 'bottom' && !cone) {
      upper(Math.max(hemY, B.yC - 0.02), topY);
      if (hemY < B.yC) for (const sgn of [1, -1]) {
        g.add(new THREE.Mesh(loft(ringsBetween(hemY, Math.min(topY, B.yC), 0.02, y => {
          const l = B.leg(y); const inf = le + (legFlare ? legFlare(y) : 0);
          return { cx: sgn * l.cx, a: l.r + inf, b: l.r * 0.95 + inf };
        }), { segs: 22 }), lin));
      }
    } else upper(hemY, slot === 'dress' && !tx.hasSleeves ? Math.min(topY, B.yB + 0.012 * k) : topY); // decote: acima do busto a pele aparece

    // mangas: braços cobertos com a cor da peça (a foto de peça aberta não "casa" com o braço)
    {
      if (tEnd > 0) {
        const yEnd = lerp(B.P0[1], B.P2[1], tEnd);
        const inf = Math.min(ease - 0.003, 0.02);
        for (const sgn of [1, -1]) {
          g.add(new THREE.Mesh(loft(ringsBetween(yEnd, B.P0[1] - 0.004, 0.02, y => {
            const q = B.arm(y); return { cx: sgn * q.cx, a: q.r + inf, b: q.r + inf };
          }), { segs: 20, capBottom: true }), lin));
          const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), lin);
          sh.scale.setScalar(B.rS * 1.12 + Math.min(inf, 0.012)); sh.position.set(sgn * B.P0[0], B.P0[1] + 0.006 * k, 0);
          g.add(sh);
        }
      }
    }
    const front = mk(1), back = mk(-1);
    g.add(front, back);
  }

  _buildShoes(g, B, item, tx) {
    const k = B.k;
    const len = B.footLen * 1.12;
    const hgt = clamp(len / tx.aspect, 0.035, 0.2);
    const color = new THREE.Color(item.hex || '#444');
    for (const s of [1, -1]) {
      const lx = s * B.leg(B.yAnkle).cx;
      const zc = len * 0.5 - 0.062;
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14),
        new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      body.scale.set(0.040 * k, Math.min(0.036, hgt * 0.42), len * 0.5);
      body.position.set(lx, Math.min(0.036, hgt * 0.42) * 0.9, zc);
      g.add(body);
      // lado de fora com a foto
      const geo = new THREE.PlaneGeometry(len, hgt);
      const toeRight = (item.toe || 'esquerda') === 'direita';
      const flip = s > 0 ? toeRight : !toeRight;
      if (flip) geo.scale(-1, 1, 1);
      const plane = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        map: tx.tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, alphaToCoverage: true }));
      plane.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      plane.position.set(lx + s * 0.0415 * k, hgt / 2 + 0.002, zc);
      g.add(plane);
    }
  }

  _buildBag(g, B, item, tx) {
    const k = B.k;
    const hgt = 0.24 * k, w = clamp(hgt * tx.aspect, 0.1, 0.5);
    const hand = B.arm(B.P2[1] + 0.01);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt),
      new THREE.MeshStandardMaterial({ map: tx.tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, alphaToCoverage: true }));
    m.position.set(hand.cx + w * 0.5 + 0.015, B.P2[1] - 0.02 - hgt * 0.38, 0.06);
    g.add(m);
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }
}
