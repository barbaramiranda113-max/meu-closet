// Avatar 3D paramétrico: gerado a partir das medidas da Barbara.
import * as THREE from '../vendor/three.module.min.js';
import { catById } from './data.js';

const TAU = Math.PI * 2;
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
  const rS = ((p.braco / 100) / TAU) * 1.08;
  const th1 = 11 * Math.PI / 180, th2 = 7 * Math.PI / 180;
  const Lu = 0.188 * H, Lf = 0.15 * H;
  const P0 = [shoulderW / 2 - 0.012, yS - 0.02 * k];
  const P1 = [P0[0] + Lu * Math.sin(th1), P0[1] - Lu * Math.cos(th1)];
  const P2 = [P1[0] + Lf * Math.sin(th2), P1[1] - Lf * Math.cos(th2)];
  const armRprof = profileFn([[0, 1.0], [0.5, 0.82], [1, 0.52]]);
  const arm = (y) => {
    let cx, t;
    if (y >= P1[1]) { const s = (P0[1] - y) / (P0[1] - P1[1]); cx = lerp(P0[0], P1[0], s); t = 0.5 * s; }
    else { const s = (P1[1] - y) / (P1[1] - P2[1]); cx = lerp(P1[0], P2[0], s); t = 0.5 + 0.5 * s; }
    return { cx, r: rS * armRprof(clamp(t, 0, 1)) };
  };

  const headH = H - yChin;
  const head = {
    cx: 0, cy: yChin + headH * 0.5 + 0.004, cz: 0.012 * k,
    ra: 0.073 * k, rb: headH * 0.515, rc: 0.09 * k,
  };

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
    if (y >= P2[1] && y <= P0[1] + 0.02 && !opts.noArms) {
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
      const th = a0 + (a1 - a0) * (j / segs);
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
    const focusY = this.zoom > 1.4 ? H * (0.52 + Math.min(0.28, (this.zoom - 1.4) * 0.22)) : H * 0.5;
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
  setProfile(p) { this.profile = { ...p }; this._schedule(); }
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
    const body = computeBody(this.profile);
    const g = new THREE.Group();
    this._buildBody(g, body);
    const worn = Object.entries(this.outfit).filter(([, it]) => it && it.image);
    const hasSlot = (s) => !!this.outfit[s];
    this._buildUnderwear(g, body, hasSlot);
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
    this.resize();
  }

  _dispose(obj) {
    obj.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && !m.map.__keep) { } m.dispose(); }); }
    });
  }

  // ---------- corpo ----------
  _buildBody(g, B) {
    const p = B.p, k = B.k;
    const skin = new THREE.MeshStandardMaterial({ color: p.pele, roughness: 0.72, metalness: 0 });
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
      const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), skin);
      hand.scale.set(0.030 * k, 0.055 * k, 0.017 * k);
      hand.position.set(s * (B.P2[0] + 0.012), B.P2[1] - 0.048 * k, 0.004);
      hand.rotation.z = s * 0.12;
      g.add(hand);
    }

    // cabeça
    const h = B.head;
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 30), skin);
    head.scale.set(h.ra, h.rb, h.rc); head.position.set(0, h.cy, h.cz);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 22), skin);
    jaw.scale.set(h.ra * 0.78, h.rb * 0.62, h.rc * 0.82); jaw.position.set(0, h.cy - h.rb * 0.5, h.cz + 0.008);
    g.add(head, jaw);
    for (const s of [1, -1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skinDark);
      ear.scale.set(0.008, 0.021, 0.014); ear.position.set(s * (h.ra - 0.001), h.cy - 0.005, h.cz - 0.002);
      g.add(ear);
    }
    this._buildFace(g, B, skin);
    this._buildHair(g, B);
  }

  _headZ(B, x, y) {
    const h = B.head;
    const t = 1 - (x / h.ra) ** 2 - ((y - h.cy) / h.rb) ** 2;
    return h.cz + h.rc * Math.sqrt(Math.max(0, t));
  }

  _buildFace(g, B, skin) {
    const p = B.p, h = B.head, k = B.k;
    const eyeY = h.cy - 0.004 * k;
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const iris = new THREE.MeshStandardMaterial({ color: p.olhos, roughness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x120a08, roughness: 0.4 });
    const hairMat = new THREE.MeshStandardMaterial({ color: p.cabelo, roughness: 0.55 });
    for (const s of [1, -1]) {
      const x = s * 0.031 * k;
      const z = this._headZ(B, x, eyeY);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), white);
      eye.scale.set(0.0125 * k, 0.0105 * k, 0.006); eye.position.set(x, eyeY, z - 0.002);
      const ir = new THREE.Mesh(new THREE.CircleGeometry(0.0082 * k, 20), iris);
      ir.position.set(x, eyeY - 0.0006, z + 0.0042);
      const pu = new THREE.Mesh(new THREE.CircleGeometry(0.0042 * k, 16), dark);
      pu.position.set(x, eyeY - 0.0006, z + 0.0046);
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.0017 * k, 10), white);
      hl.position.set(x + 0.003 * k, eyeY + 0.003 * k, z + 0.0050);
      const lash = new THREE.Mesh(new THREE.TorusGeometry(0.0125 * k, 0.0017, 6, 20, Math.PI * 0.95), dark);
      lash.position.set(x, eyeY - 0.0008, z + 0.0016); lash.rotation.z = Math.PI * 0.025;
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.026 * k, 0.0042, 0.004), hairMat);
      const by = eyeY + 0.0235 * k;
      brow.position.set(x, by, this._headZ(B, x, by) + 0.001); brow.rotation.z = s * -0.14;
      // blush
      const blushTex = this._blushTex || (this._blushTex = makeGradientTexture('rgba(255,120,150,0.55)', 'rgba(255,120,150,0)'));
      const blush = new THREE.Mesh(new THREE.PlaneGeometry(0.036 * k, 0.026 * k),
        new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false }));
      const bx = s * 0.045 * k, byy = eyeY - 0.03 * k;
      blush.position.set(bx, byy, this._headZ(B, bx, byy) + 0.0015);
      blush.lookAt(bx * 2.2, byy, blush.position.z + 0.2);
      g.add(eye, ir, pu, hl, lash, brow, blush);
    }
    // nariz
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(p.pele).multiplyScalar(0.94), roughness: 0.8 }));
    nose.scale.set(0.0085 * k, 0.011 * k, 0.0095 * k);
    const ny = eyeY - 0.034 * k;
    nose.position.set(0, ny, this._headZ(B, 0, ny) + 0.003);
    g.add(nose);
    // boca
    const my = eyeY - 0.062 * k;
    const lips = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: p.labios, roughness: 0.35 }));
    lips.scale.set(0.0165 * k, 0.0058 * k, 0.0055);
    lips.position.set(0, my, this._headZ(B, 0, my) + 0.0006);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.0155 * k, 0.0014, 6, 16, Math.PI * 0.7), new THREE.MeshStandardMaterial({ color: new THREE.Color(p.labios).multiplyScalar(0.75) }));
    smile.rotation.z = Math.PI * 1.15; smile.position.set(0, my + 0.0075 * k, this._headZ(B, 0, my) + 0.0016);
    g.add(lips, smile);
  }

  _buildHair(g, B) {
    const p = B.p, h = B.head, k = B.k;
    const vol = p.cabeloTextura || 0;
    const mat = new THREE.MeshStandardMaterial({ color: p.cabelo, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
    const volAdd = [0, 0.012, 0.03][vol] * k;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 30), mat);
    cap.scale.set(h.ra * 1.10 + volAdd, h.rb * 1.075 + volAdd * 0.8, h.rc * 1.12 + volAdd);
    cap.position.set(0, h.cy + 0.008, h.cz - 0.014 * k - volAdd * 0.3);
    g.add(cap);
    // nuca
    const nape = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat);
    nape.scale.set(h.ra * 1.02 + volAdd, h.rb * 0.78, h.rc * 0.92 + volAdd);
    nape.position.set(0, h.cy - h.rb * 0.42, h.cz - 0.034 * k);
    g.add(nape);

    if (p.franja) {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), mat);
      bang.scale.set(h.ra * 0.98, h.rb * 0.30, h.rc * 0.42);
      const by = h.cy + h.rb * 0.58;
      bang.position.set(0, by, this._headZ(B, 0, by) - h.rc * 0.18);
      bang.rotation.x = -0.35;
      g.add(bang);
    }

    const style = p.cabeloEstilo;
    if (style === 'coque') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), mat);
      bun.scale.setScalar(0.046 * k * (1 + vol * 0.18));
      bun.position.set(0, h.cy + h.rb * 0.92, h.cz - 0.045 * k);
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
      const topY = h.cy + h.rb * 0.55;
      const tail = new THREE.Mesh(loft(ringsBetween(endY, topY, 0.02, y => {
        const t = (y - endY) / (topY - endY);
        return { cx: Math.sin(y * 30) * 0.003 * vol, cz: h.cz - h.rc * 1.0 - 0.02 * k - (1 - t) * 0.004, a: 0.02 * k * (0.5 + t * 0.7) * (1 + vol * 0.3), b: 0.02 * k * (0.5 + t * 0.7) * (1 + vol * 0.3) };
      }), { segs: 16, capBottom: true }), mat);
      g.add(tail);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.02 * k, 0.005, 8, 18), new THREE.MeshStandardMaterial({ color: 0xff5fa8, roughness: 0.4 }));
      tie.rotation.x = Math.PI / 2; tie.position.set(0, topY - 0.01, h.cz - h.rc * 1.0 - 0.018 * k);
      g.add(tie);
      return;
    }
    if (!lenY) return;
    const yTop = h.cy + 0.01;
    const amp = [0, 0.006, 0.014][vol] * k;
    const freq = [0, 55, 38][vol];
    const outv = [0, 0.004, 0.018][vol] * k + volAdd * 0.5;
    const curtain = new THREE.Mesh(loft(ringsBetween(lenY, yTop, 0.016, y => {
      const sh = clamp((h.cy - y) / (h.rb * 1.0), 0, 1);
      const ha = h.ra * 1.08 * Math.sqrt(Math.max(0.12, 1 - Math.pow(clamp((y - h.cy) / h.rb, -1, 1), 2)));
      const hb = h.rc * 1.08 * Math.sqrt(Math.max(0.12, 1 - Math.pow(clamp((y - h.cy) / h.rb, -1, 1), 2)));
      const [ta, tb] = B.torsoAB(Math.min(y, B.yN));
      const w = smooth((B.yChin + 0.01 - y) / (0.07 * k));
      const a = lerp(ha, Math.max(ta * 0.97 + 0.012, 0.075 * k), w) + outv + Math.sin(y * freq) * amp;
      const b = lerp(hb, tb + 0.022 * k, w) + outv + Math.cos(y * freq * 0.8) * amp;
      const cz = lerp(h.cz - 0.014 * k, -0.004, w);
      return { cx: 0, cz, a, b };
    }), { segs: 30, a0: Math.PI * 0.52, a1: Math.PI * 1.48 }), mat);
    g.add(curtain);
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
      if (fit === 'evase') cone = { hemY, flare: 0.11 };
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
    const opts = { ease, cone, legFlare, noArms: slot === 'bottom' };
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
      rowX.push(Math.max(rowHalf, bodyHalf, 0.01)); rowUL.push(uL); rowUR.push(uR);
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
    } else upper(hemY, topY);

    // mangas: braços cobertos com a cor da peça (a foto de peça aberta não "casa" com o braço)
    if (clampTorso) {
      const mg = item.mangas || (tx.hasSleeves ? (slot === 'outer' ? 'longa' : 'curta') : 'sem');
      const tEnd = { sem: 0, curta: 0.3, tres: 0.72, longa: 0.97 }[mg] || 0;
      if (tEnd > 0) {
        const yEnd = lerp(B.P0[1], B.P2[1], tEnd);
        const inf = ease - 0.003;
        for (const sgn of [1, -1]) {
          g.add(new THREE.Mesh(loft(ringsBetween(yEnd, B.P0[1] - 0.004, 0.02, y => {
            const q = B.arm(y); return { cx: sgn * q.cx, a: q.r + inf, b: q.r + inf };
          }), { segs: 20, capBottom: true }), lin));
          const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), lin);
          sh.scale.setScalar(B.rS * 1.04 + inf); sh.position.set(sgn * B.P0[0], B.P0[1] - 0.004, 0);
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
