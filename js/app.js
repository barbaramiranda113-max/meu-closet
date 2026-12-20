import { db, uid, exportBackup, importBackup, wipeAll } from './db.js';
import {
  CATEGORIAS, catById, SLOTS, GRUPOS, STATUS, FITS, PELES, CABELOS, OLHOS, LABIOS,
  DEFAULT_PROFILE, APARENCIA, MEDIDAS_BARBARA, MEDIDAS, COMP_CABELO, ESTILO_CABELO, TEXTURA_CABELO, DIAS, DIAS_LONGO,
} from './data.js';
import { CutoutEditor, analyzeColor, classifyColor } from './cutout.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SING = { camisetas: 'Camiseta', blusas: 'Blusa', casacos: 'Casaco', calcas: 'Calça', shorts: 'Shorts', saias: 'Saia', vestidos: 'Vestido', sapatos: 'Sapato', bolsas: 'Bolsa', acessorios: 'Acessório' };

const FEM = new Set(['camisetas', 'blusas', 'calcas', 'saias', 'bolsas']);
function defName(cat, cor) {
  let c = cor || '';
  if (FEM.has(cat)) c = c.replace(/\b(branc|pret|amarel|vermelh|rox|escur|clar)o\b/g, '$1a');
  return `${SING[cat]} ${c}`.trim();
}
const S = {
  items: [], looks: [], profile: { ...DEFAULT_PROFILE }, plan: {}, outfit: {},
  tab: 'closet', cat: 'todas', status: 'todas', weekOffset: 0, avatar: null,
};

// ---------------------------------------------------------------- util
const urlCache = new Map();
function imgUrl(it) {
  if (!it.image) return '';
  const key = it.id + ':' + (it.updatedAt || it.createdAt || 0);
  if (!urlCache.has(key)) urlCache.set(key, URL.createObjectURL(it.image));
  return urlCache.get(key);
}
const byId = (id) => S.items.find(i => i.id === id);
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => isoDate(new Date());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtDay = (d) => `${DIAS_LONGO[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false; buzz(10);
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
}
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ---------------------------------------------------------------- sheet
let sheetOnClose = null;
let ignorePops = 0;
const buzz = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { } };
function openSheet(html, onMount) {
  const sh = $('#sheet');
  sh.innerHTML = html;
  if ($('#overlay').hidden && !(history.state && history.state.sheet)) history.pushState({ sheet: 1 }, '');
  $('#overlay').hidden = false;
  sh.scrollTop = 0;
  sh.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
  if (onMount) onMount(sh);
}
function closeSheet(fromPop) {
  $('#overlay').hidden = true; $('#sheet').innerHTML = '';
  if (sheetOnClose) { const f = sheetOnClose; sheetOnClose = null; f(); }
  // o botão "voltar" do celular fecha a janela: tira a entrada do histórico (se nenhuma outra abriu em seguida)
  if (fromPop !== true) setTimeout(() => {
    if ($('#overlay').hidden && history.state && history.state.sheet) { ignorePops++; history.back(); }
  }, 0);
}
window.addEventListener('popstate', () => {
  if (ignorePops > 0) { ignorePops--; return; }
  if (!$('#overlay').hidden) closeSheet(true);
});
$('#overlay').addEventListener('pointerdown', e => { if (e.target.id === 'overlay') closeSheet(); });
sheetFocusFix();
function sheetFocusFix() {
  document.addEventListener('focusin', e => {
    const t = e.target; if (!t.matches || !t.matches('input[type=text],input[type=number],textarea,select')) return;
    setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { } }, 320);
  });
}

function promptSheet(title, label, value = '', okText = 'Salvar') {
  return new Promise(resolve => {
    let done = false;
    sheetOnClose = () => { if (!done) resolve(null); };
    openSheet(`<button class="x" data-close>✕</button><h2>${esc(title)}</h2>
      <label class="field"><span>${esc(label)}</span><input type="text" id="pr-in" value="${esc(value)}"></label>
      <div class="row-actions"><button class="btn primary" id="pr-ok">${esc(okText)}</button></div>`, sh => {
      const inp = $('#pr-in', sh); setTimeout(() => { inp.focus(); inp.select(); }, 60);
      const ok = () => { done = true; const v = inp.value.trim(); closeSheet(); resolve(v || null); };
      $('#pr-ok', sh).addEventListener('click', ok);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    });
  });
}
function confirmSheet(title, text, okText = 'Sim') {
  return new Promise(resolve => {
    let done = false;
    sheetOnClose = () => { if (!done) resolve(false); };
    openSheet(`<button class="x" data-close>✕</button><h2>${esc(title)}</h2><p class="hint">${esc(text)}</p>
      <div class="row-actions"><button class="btn danger" id="cf-ok">${esc(okText)}</button><button class="btn ghost" data-close>Cancelar</button></div>`, sh => {
      $('#cf-ok', sh).addEventListener('click', () => { done = true; closeSheet(); resolve(true); });
    });
  });
}

// ---------------------------------------------------------------- dados
async function loadAll() {
  S.items = await db.all('items');
  S.looks = (await db.all('looks')).sort((a, b) => b.createdAt - a.createdAt);
  const savedProfile = await db.getKV('profile', {});
  S.profile = { ...DEFAULT_PROFILE, ...savedProfile };
  if (savedProfile.visual !== DEFAULT_PROFILE.visual) { // novo visual: aparência padrão atualizada (medidas ficam como estão)
    for (const k of APARENCIA) S.profile[k] = DEFAULT_PROFILE[k];
    await db.setKV('profile', S.profile);
  }
  if (savedProfile.medidasV !== DEFAULT_PROFILE.medidasV) { // medidas reais da Barbara
    for (const k of MEDIDAS_BARBARA) S.profile[k] = DEFAULT_PROFILE[k];
    await db.setKV('profile', S.profile);
  }
  S.plan = await db.getKV('plan', {});
  S.outfit = await db.getKV('outfit', {});
  // limpa referências quebradas
  for (const s of Object.keys(S.outfit)) if (!byId(S.outfit[s])) delete S.outfit[s];
}
const saveProfile = debounce(() => db.setKV('profile', S.profile), 300);
const savePlan = () => db.setKV('plan', S.plan);
const saveOutfit = () => db.setKV('outfit', S.outfit);
async function saveItem(it) { it.updatedAt = Date.now(); await db.put('items', it); }

// ---------------------------------------------------------------- avatar
async function initAvatar() {
  try {
    const { AvatarView } = await import('./avatar.js');
    S.avatar = new AvatarView($('#avatarHost'));
    S.avatar.setProfile(S.profile);
    applyOutfit();
    restoreGlb();
  } catch (err) {
    console.error(err);
    $('#avatarHost').innerHTML = '<div style="padding:30px;text-align:center;font-weight:800">Não consegui abrir o 3D neste aparelho 😢<br><small>Seu navegador precisa suportar WebGL.</small></div>';
  }
}
function outfitItems() {
  const o = {};
  for (const [slot, id] of Object.entries(S.outfit)) { const it = byId(id); if (it) o[slot] = it; }
  return o;
}
function applyOutfit() {
  if (S.avatar) S.avatar.setOutfit(outfitItems());
  updateStageNote();
}
function updateStageNote() {
  const note = $('#stageNote');
  if (S.tab !== 'looks') { note.textContent = ''; return; }
  const items = Object.values(outfitItems());
  const sujas = items.filter(i => i.status !== 'limpa');
  note.textContent = sujas.length ? `🧺 ${sujas.map(i => i.name).slice(0, 2).join(', ')}${sujas.length > 2 ? '…' : ''} ainda não está pronta` : '';
}
function toggleWear(slot, id) {
  if (S.outfit[slot] === id) delete S.outfit[slot];
  else {
    S.outfit[slot] = id;
    if (slot === 'dress') { delete S.outfit.top; delete S.outfit.bottom; }
    if (slot === 'top' || slot === 'bottom') delete S.outfit.dress;
  }
  saveOutfit(); applyOutfit(); renderLooks();
}
function wearIds(ids) {
  S.outfit = {};
  for (const id of ids) {
    const it = byId(id); if (!it) continue;
    const slot = catById(it.category).slot; if (slot) S.outfit[slot] = id;
  }
  saveOutfit(); applyOutfit();
}

// ---------------------------------------------------------------- abas
function showTab(id) {
  S.tab = id;
  $$('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + id));
  $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === id));
  $('#fab').hidden = id !== 'closet';
  const host = id === 'eu' ? $('#stageEu') : id === 'looks' ? $('#stageLooks') : null;
  if (host) { host.appendChild($('#stage')); requestAnimationFrame(() => S.avatar && S.avatar.resize()); }
  $('#main').scrollTop = 0;
  render();
}
function render() {
  renderStats();
  if (S.tab === 'closet') renderCloset();
  if (S.tab === 'eu') renderEu();
  if (S.tab === 'looks') { renderLooks(); updateStageNote(); }
  if (S.tab === 'lavanderia') renderLaundry();
  if (S.tab === 'semana') renderWeek();
}
function renderDemoBar() {
  const bar = $('#demoBar'); if (!bar) return;
  const n = S.items.filter(i => i.demo).length;
  bar.hidden = !n;
  if (n) bar.innerHTML = `<span>🧪 <b>Modo teste:</b> ${n} peças de exemplo</span><button class="btn small-t" id="demo-off">Sair do teste</button>`;
}
function renderStats() {
  renderDemoBar();
  const sujas = S.items.filter(i => i.status === 'suja').length;
  const lav = S.items.filter(i => i.status === 'lavando').length;
  $('#stats').innerHTML = `<b>${S.items.length}</b> peças${sujas || lav ? ` <span class="nw">🧺 <b>${sujas}</b>${lav ? ` 🫧 <b>${lav}</b>` : ''}</span>` : ''}`;
}

// ---------------------------------------------------------------- closet
function renderCloset() {
  const counts = {}; for (const c of CATEGORIAS) counts[c.id] = S.items.filter(i => i.category === c.id).length;
  $('#catChips').innerHTML =
    `<button class="chip ${S.cat === 'todas' ? 'on' : ''}" data-cat="todas">Tudo<small>${S.items.length}</small></button>` +
    CATEGORIAS.map(c => `<button class="chip ${S.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${c.emoji} ${c.nome}<small>${counts[c.id]}</small></button>`).join('');
  $('#statusChips').innerHTML = [['todas', 'Todas'], ['limpa', '✨ Prontas'], ['suja', '🧺 Pra lavar'], ['lavando', '🫧 Lavando']]
    .map(([id, n]) => `<button class="mini ${S.status === id ? 'on' : ''}" data-st="${id}">${n}</button>`).join('');
  let list = S.items.filter(i => (S.cat === 'todas' || i.category === S.cat) && (S.status === 'todas' || i.status === S.status));
  list.sort((a, b) => b.createdAt - a.createdAt);
  if (!list.length) {
    $('#closetGrid').innerHTML = S.items.length
      ? `<div class="empty"><span class="big">🔍</span>Nada por aqui com esse filtro.</div>`
      : `<div class="empty"><span class="big">👗</span>Seu closet está vazio!<br>Toque no <b>＋</b> e tire foto de uma peça.<br><small>Pode ser em cima da cama, do chão, em qualquer fundo — eu recorto pra você.</small><br><button class="btn yellow" id="demo-go" style="margin-top:16px">🧪 Ver com peças de exemplo</button></div>`;
    return;
  }
  $('#closetGrid').innerHTML = list.map(it => `
    <button class="card ${it.status}" data-id="${it.id}">
      <div class="img"><img src="${imgUrl(it)}" alt="${esc(it.name)}" loading="lazy"></div>
      ${it.status !== 'limpa' ? `<span class="badge">${STATUS.find(s => s.id === it.status).emoji}</span>` : ''}
      <div class="cap"><span class="dot" style="background:${esc(it.hex)}"></span>${esc(it.name)}</div>
    </button>`).join('');
}
$('#catChips').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { S.cat = b.dataset.cat; renderCloset(); } });
$('#statusChips').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) { S.status = b.dataset.st; renderCloset(); } });
$('#closetGrid').addEventListener('click', e => { const c = e.target.closest('[data-id]'); if (c) openItem(c.dataset.id); });

// ---------------------------------------------------------------- formulário da peça
function itemFormHTML(d) {
  const cat = catById(d.category);
  return `
  <label class="field"><span>Nome da peça</span><input type="text" id="f-nome" value="${esc(d.name)}" placeholder="Ex.: Blusa rosa de alcinha"></label>
  <div class="sub">Categoria</div>
  <div class="seg" id="f-cat">${CATEGORIAS.map(c => `<button type="button" data-v="${c.id}" class="${d.category === c.id ? 'on' : ''}">${c.emoji} ${c.nome}</button>`).join('')}</div>
  <div class="sub">Cor <small id="f-cornome" style="color:var(--suave)">${esc(d.colorName || '')}</small></div>
  <div class="two">
    <label class="field" style="margin:0"><input type="color" id="f-hex" value="${esc(d.hex)}" style="width:100%;height:44px;padding:3px;border:2px solid var(--preto);border-radius:14px;background:#fff"></label>
    <label class="field" style="margin:0;display:flex;align-items:center;gap:8px;font-weight:800;font-size:13px"><input type="checkbox" id="f-delicada" ${d.delicate ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--rosa-forte)"> Delicada (lavar à mão)</label>
  </div>
  <div class="sub">Pra lavar, vai junto com as roupas…</div>
  <div class="seg" id="f-grupo">${GRUPOS.map(g => `<button type="button" data-v="${g.id}" class="${d.group === g.id ? 'on' : ''}">${g.emoji} ${g.nome}</button>`).join('')}</div>
  <details class="tips" ${cat.slot ? '' : 'hidden'} id="f-avatar-box">
    <summary>Como essa peça veste no avatar</summary>
    <div id="f-mangas-box" ${['top', 'outer'].includes(cat.slot) ? '' : 'hidden'}>
      <div class="sub">Mangas</div>
      <div class="seg" id="f-mangas">${[['auto', 'Automático'], ['sem', 'Sem manga'], ['curta', 'Curta'], ['tres', '3/4'], ['longa', 'Longa']].map(([v, n]) => `<button type="button" data-v="${v}" class="${(d.mangas || 'auto') === v ? 'on' : ''}">${n}</button>`).join('')}</div>
    </div>
    <div id="f-len-box" ${['top', 'outer', 'bottom', 'dress'].includes(cat.slot) ? '' : 'hidden'}>
      <div class="sub">Tamanho (altura da barra)</div>
      <input type="range" id="f-len" min="0" max="100" value="${d.lenPct}">
      <div class="sub">Caimento</div>
      <div class="seg" id="f-fit">${FITS.map(f => `<button type="button" data-v="${f.id}" class="${d.fit === f.id ? 'on' : ''}">${f.nome}</button>`).join('')}</div>
    </div>
    <div id="f-toe-box" ${cat.slot === 'shoes' ? '' : 'hidden'}>
      <div class="sub">Na foto, o bico do sapato aponta para…</div>
      <div class="seg" id="f-toe"><button type="button" data-v="esquerda" class="${(d.toe || 'esquerda') === 'esquerda' ? 'on' : ''}">⬅️ Esquerda</button><button type="button" data-v="direita" class="${d.toe === 'direita' ? 'on' : ''}">Direita ➡️</button></div>
    </div>
  </details>`;
}
function wireItemForm(root, d, flags = {}) {
  const seg = (id, cb) => $(id, root).addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    $$('button', $(id, root)).forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v);
  });
  seg('#f-cat', v => {
    d.category = v; const c = catById(v);
    d.lenPct = c.len; d.fit = c.fit; $('#f-len', root).value = c.len;
    $$('#f-fit button', root).forEach(x => x.classList.toggle('on', x.dataset.v === d.fit));
    $('#f-avatar-box', root).hidden = !c.slot;
    $('#f-len-box', root).hidden = !['top', 'outer', 'bottom', 'dress'].includes(c.slot);
    $('#f-mangas-box', root).hidden = !['top', 'outer'].includes(c.slot);
    $('#f-toe-box', root).hidden = c.slot !== 'shoes';
    flags.catTouched = true;
    if (!flags.nameTouched) { $('#f-nome', root).value = defName(v, d.colorName); d.name = $('#f-nome', root).value; }
  });
  seg('#f-grupo', v => { d.group = v; flags.groupTouched = true; });
  seg('#f-fit', v => { d.fit = v; });
  seg('#f-mangas', v => { d.mangas = v === 'auto' ? undefined : v; });
  seg('#f-toe', v => { d.toe = v; });
  $('#f-nome', root).addEventListener('input', e => { d.name = e.target.value; flags.nameTouched = true; });
  $('#f-len', root).addEventListener('input', e => { d.lenPct = +e.target.value; });
  $('#f-delicada', root).addEventListener('change', e => { d.delicate = e.target.checked; });
  $('#f-hex', root).addEventListener('input', e => {
    d.hex = e.target.value; flags.colorTouched = true;
    const r = parseInt(d.hex.slice(1, 3), 16), g = parseInt(d.hex.slice(3, 5), 16), b = parseInt(d.hex.slice(5, 7), 16);
    const cl = classifyColor(r, g, b); d.colorName = cl.nome;
    $('#f-cornome', root).textContent = cl.nome;
    if (!flags.groupTouched) { d.group = cl.group; $$('#f-grupo button', root).forEach(x => x.classList.toggle('on', x.dataset.v === d.group)); }
  });
}

// ---------------------------------------------------------------- adicionar peça (recorte)
function addSheet() {
  openSheet(`<button class="x" data-close>✕</button><h2>Nova peça</h2>
    <p class="hint">Dica: estenda a peça num lugar com boa luz, de frente, e tire a foto de cima. Um fundo liso (lençol, chão) ajuda o recorte.</p>
    <div class="add-opts">
      <button class="btn primary" id="add-cam"><span>📸</span><div>Tirar foto agora<small>abre a câmera</small></div></button>
      <button class="btn" id="add-gal"><span>🖼️</span><div>Escolher da galeria<small>pode escolher várias de uma vez</small></div></button>
    </div>`, sh => {
    $('#add-cam', sh).addEventListener('click', () => { sheetOnClose = null; closeSheet(); $('#camInput').click(); });
    $('#add-gal', sh).addEventListener('click', () => { sheetOnClose = null; closeSheet(); $('#fileInput').click(); });
  });
}
$('#fab').addEventListener('click', addSheet);
async function handlePicked(e) {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  for (let i = 0; i < files.length; i++) {
    const saved = await cutoutSheet(files[i], i + 1, files.length);
    if (saved === 'stop') break;
  }
}
$('#fileInput').addEventListener('change', handlePicked);
$('#camInput').addEventListener('change', handlePicked);

function cutoutSheet(file, n, total) {
  return new Promise(resolve => {
    let finished = false;
    sheetOnClose = () => { if (!finished) resolve('stop'); };
    const d = { name: '', category: 'camisetas', hex: '#cccccc', colorName: '', group: 'coloridas', delicate: false, lenPct: 55, fit: 'justo', toe: 'esquerda' };
    const flags = {};
    openSheet(`
      <button class="x" data-close>✕</button>
      <h2>Nova peça ${total > 1 ? `(${n} de ${total})` : ''}</h2>
      <p class="hint" id="cut-hint"><span class="loading">⏳</span> Recortando o fundo…</p>
      <div class="cutout-wrap"><canvas id="cut"></canvas><div class="brush-ring" id="cut-ring"></div></div>
      <div class="tools" id="cut-tools">
        <button class="btn on" data-tool="erase">🧽 Apagar</button>
        <button class="btn" data-tool="restore">🖌️ Restaurar</button>
        <button class="btn" data-tool="bg">👆 Tocar no fundo</button>
        <button class="btn" id="cut-undo">↩️ Desfazer</button>
        <button class="btn" id="cut-reset">♻️ Refazer</button>
        <button class="btn" id="cut-ai">✨ Recorte com IA</button>
        <button class="btn on" id="cut-off">☝️ Pincel acima do dedo</button>
      </div>
      <label class="field"><span>Recorte do fundo (mais alto = tira mais)</span><input type="range" id="cut-tol" min="5" max="60" value="18"></label>
      <label class="field"><span>Tamanho do pincel</span><input type="range" id="cut-size" min="6" max="80" value="26"></label>
      <hr style="border:0;border-top:2px dashed var(--rosa-claro);margin:14px 0">
      ${itemFormHTML(d)}
      <div class="row-actions"><button class="btn primary" id="cut-save" disabled>💖 Guardar no closet</button></div>
    `, async sh => {
      const canvas = $('#cut', sh);
      const ed = new CutoutEditor(canvas);
      let tool = 'erase';
      wireItemForm(sh, d, flags);
      try { await ed.load(file); }
      catch (err) { $('#cut-hint', sh).textContent = 'Não consegui abrir essa foto 😢'; return; }
      $('#cut-hint', sh).textContent = 'Passe o dedo para apagar o que sobrou, ou restaurar o que sumiu.';
      $('#cut-save', sh).disabled = false;
      $('#cut-tol', sh).value = ed.tol;

      const autoFill = () => {
        const a = analyzeColor(ed.exportCanvas());
        if (!flags.colorTouched) { d.hex = a.hex; d.colorName = a.nome; $('#f-hex', sh).value = a.hex; $('#f-cornome', sh).textContent = a.nome; }
        if (!flags.groupTouched && !flags.colorTouched) { d.group = a.group; $$('#f-grupo button', sh).forEach(x => x.classList.toggle('on', x.dataset.v === d.group)); }
        if (!flags.nameTouched) { d.name = defName(d.category, d.colorName); $('#f-nome', sh).value = d.name; }
      };
      autoFill();

      $('#cut-tools', sh).addEventListener('click', e => {
        const b = e.target.closest('[data-tool]'); if (!b) return;
        tool = b.dataset.tool; $$('[data-tool]', sh).forEach(x => x.classList.toggle('on', x === b));
        if (tool === 'bg') toast('Toque na cor do fundo que ainda está na foto');
      });
      $('#cut-undo', sh).addEventListener('click', () => { if (!ed.undo()) toast('Nada pra desfazer'); });
      $('#cut-reset', sh).addEventListener('click', () => { ed.resetAuto(); $('#cut-tol', sh).value = ed.tol; toast('Recorte automático refeito'); autoFill(); });
      $('#cut-tol', sh).addEventListener('input', debounce(e => { ed.autoCut(+e.target.value); autoFill(); }, 120));
      $('#cut-ai', sh).addEventListener('click', async e => {
        const btn = e.currentTarget; const old = btn.textContent;
        btn.textContent = '⏳ Pensando…'; btn.disabled = true;
        try { await ed.applyAI(); autoFill(); toast('Pronto! Ajuste com o pincel se precisar'); }
        catch (err) { console.error(err); toast('A IA precisa de internet. Use o pincel ou "Tocar no fundo".'); }
        btn.textContent = old; btn.disabled = false;
      });

      // pincel
      let drawing = false, last = null, offsetOn = true;
      const ring = $('#cut-ring', sh);
      $('#cut-off', sh).addEventListener('click', e => { offsetOn = !offsetOn; e.currentTarget.classList.toggle('on', offsetOn); });
      // com o dedo, o pincel fica um pouco acima (pra você enxergar onde está pintando)
      const pos = (ev) => {
        const r = canvas.getBoundingClientRect();
        const lift = (offsetOn && ev.pointerType !== 'mouse' && tool !== 'bg') ? (+$('#cut-size', sh).value / 2 + 34) : 0;
        const cx = ev.clientX - r.left, cy = Math.max(0, ev.clientY - r.top - lift);
        if (lift) {
          const d = (+$('#cut-size', sh).value);
          const w = canvas.parentElement.getBoundingClientRect();
          ring.style.cssText = `width:${d}px;height:${d}px;left:${cx + (r.left - w.left)}px;top:${cy + (r.top - w.top)}px`;
          ring.classList.add('on'); ring.classList.toggle('restore', tool === 'restore');
        } else ring.classList.remove('on');
        return [cx * canvas.width / r.width, cy * canvas.width / r.width];
      };
      const radius = () => (+$('#cut-size', sh).value) * (canvas.width / canvas.getBoundingClientRect().width) / 2;
      canvas.addEventListener('pointerdown', ev => {
        ev.preventDefault(); canvas.setPointerCapture(ev.pointerId);
        const [x, y] = pos(ev);
        if (tool === 'bg') { ed.setBgFromPoint(x, y); autoFill(); return; }
        ed.snapshot(); drawing = true; last = [x, y]; ed.brush(x, y, radius(), tool);
      });
      canvas.addEventListener('pointermove', ev => {
        if (!drawing) return; ev.preventDefault();
        const [x, y] = pos(ev); const r = radius();
        const dist = Math.hypot(x - last[0], y - last[1]);
        const steps = Math.max(1, Math.ceil(dist / (r * 0.4)));
        for (let i = 1; i <= steps; i++) ed.brush(last[0] + (x - last[0]) * i / steps, last[1] + (y - last[1]) * i / steps, r, tool);
        last = [x, y];
      });
      const stop = () => { ring.classList.remove('on'); if (drawing) { drawing = false; autoFill(); } };
      canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop);

      $('#cut-save', sh).addEventListener('click', async () => {
        if (!ed.hasContent()) { toast('A peça ficou apagada! Use "Restaurar" ou "Refazer".'); return; }
        const out = ed.exportCanvas();
        let blob = await new Promise(r => out.toBlob(r, 'image/webp', 0.9));
        if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => out.toBlob(r, 'image/png'));
        const cat = catById(d.category);
        const item = {
          id: uid(), name: d.name.trim() || defName(d.category, d.colorName), category: d.category,
          hex: d.hex, colorName: d.colorName, group: d.group, delicate: d.delicate,
          lenPct: d.lenPct, fit: d.fit, toe: d.toe, mangas: d.mangas, status: 'limpa', wornCount: 0, lastWorn: null,
          createdAt: Date.now(), image: blob,
        };
        await db.put('items', item); S.items.push(item);
        finished = true; closeSheet(); render();
        toast(`${cat.emoji} ${item.name} guardada!`);
        resolve('ok');
      });
    });
  });
}

// ---------------------------------------------------------------- detalhe da peça
function openItem(id) {
  const it = byId(id); if (!it) return;
  const d = { name: it.name, category: it.category, hex: it.hex, colorName: it.colorName, group: it.group, delicate: !!it.delicate, lenPct: it.lenPct ?? catById(it.category).len, fit: it.fit || catById(it.category).fit, toe: it.toe || 'esquerda', mangas: it.mangas };
  const flags = { nameTouched: true, groupTouched: true };
  const slot = catById(it.category).slot;
  openSheet(`
    <button class="x" data-close>✕</button>
    <h2>${esc(it.name)}</h2>
    <div class="preview-big"><img src="${imgUrl(it)}" alt=""></div>
    <div class="sub">Como ela está agora?</div>
    <div class="seg" id="st-seg">${STATUS.map(s => `<button type="button" data-v="${s.id}" class="${it.status === s.id ? 'on' : ''}">${s.emoji} ${s.nome}</button>`).join('')}</div>
    <p class="hint">${it.wornCount ? `Já usada ${it.wornCount}x${it.lastWorn ? ` · última vez ${fromIso(it.lastWorn).toLocaleDateString('pt-BR')}` : ''}.` : 'Ainda não usada por aqui.'}</p>
    ${itemFormHTML(d)}
    <div class="row-actions">
      <button class="btn primary" id="it-save">💾 Salvar</button>
      ${slot ? '<button class="btn yellow" id="it-wear">✨ Vestir no avatar</button>' : ''}
      <button class="btn danger" id="it-del">🗑️ Excluir</button>
    </div>`, sh => {
    wireItemForm(sh, d, flags);
    let status = it.status;
    $('#st-seg', sh).addEventListener('click', async e => {
      const b = e.target.closest('button[data-v]'); if (!b) return;
      status = b.dataset.v; $$('#st-seg button', sh).forEach(x => x.classList.toggle('on', x === b));
    });
    const commit = async () => {
      Object.assign(it, { name: d.name.trim() || it.name, category: d.category, hex: d.hex, colorName: d.colorName, group: d.group, delicate: d.delicate, lenPct: d.lenPct, fit: d.fit, toe: d.toe, mangas: d.mangas, status });
      await saveItem(it);
    };
    $('#it-save', sh).addEventListener('click', async () => { await commit(); closeSheet(); render(); applyOutfit(); toast('Salvo! 💕'); });
    const w = $('#it-wear', sh);
    if (w) w.addEventListener('click', async () => {
      await commit(); closeSheet();
      const sl = catById(it.category).slot;
      if (S.outfit[sl] !== it.id) toggleWear(sl, it.id);
      showTab('looks');
    });
    $('#it-del', sh).addEventListener('click', async () => {
      closeSheet();
      if (!(await confirmSheet('Excluir peça?', `"${it.name}" vai sair do closet, dos looks e da semana.`, 'Excluir'))) return;
      await db.del('items', it.id); S.items = S.items.filter(x => x.id !== it.id);
      for (const l of S.looks) { const n = l.itemIds.filter(x => x !== it.id); if (n.length !== l.itemIds.length) { l.itemIds = n; await db.put('looks', l); } }
      for (const k of Object.keys(S.plan)) S.plan[k].itemIds = S.plan[k].itemIds.filter(x => x !== it.id);
      for (const s of Object.keys(S.outfit)) if (S.outfit[s] === it.id) delete S.outfit[s];
      await savePlan(); await saveOutfit(); applyOutfit(); render(); toast('Peça excluída');
    });
  });
}

// ---------------------------------------------------------------- EU
function renderEu() {
  const p = S.profile;
  renderGlb();
  $('#pf-nome').value = p.nome || '';
  $('#medidas').innerHTML = MEDIDAS.map(m => `
    <div class="med">
      <label for="m-${m.k}">${m.label}</label>
      <div class="num"><input type="number" inputmode="decimal" id="m-${m.k}" data-k="${m.k}" min="${m.min}" max="${m.max}" value="${p[m.k]}"><small>${m.un}</small></div>
      <input type="range" data-k="${m.k}" min="${m.min}" max="${m.max}" step="1" value="${p[m.k]}">
    </div>`).join('');
  const sw = (key, list) => `<div class="sw" data-sw="${key}">${list.map(c => `<button style="background:${c}" data-v="${c}" class="${p[key] === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`;
  const seg = (key, list) => `<div class="seg" data-seg="${key}">${list.map(o => `<button data-v="${o.id}" class="${String(p[key]) === String(o.id) ? 'on' : ''}">${o.nome}</button>`).join('')}</div>`;
  $('#caracs').innerHTML = `
    <div class="sub">Tom de pele</div>${sw('pele', PELES)}
    <div class="sub">Cor do cabelo</div>${sw('cabelo', CABELOS)}
    <div class="sub">Comprimento</div>${seg('cabeloComp', COMP_CABELO)}
    <div class="sub">Penteado</div>${seg('cabeloEstilo', ESTILO_CABELO)}
    <div class="sub">Textura</div>${seg('cabeloTextura', TEXTURA_CABELO)}
    <div class="seg"><button data-toggle="franja" class="${p.franja ? 'on' : ''}">Com franja</button></div>
    <div class="sub">Cor dos olhos</div>${sw('olhos', OLHOS)}
    <div class="sub">Cor do batom</div>${sw('labios', LABIOS)}
    <div class="sub">Detalhes</div>
    <div class="seg">
      <button data-toggle="delineado" class="${p.delineado ? 'on' : ''}">Delineado</button>
      <button data-toggle="piercing" class="${p.piercing ? 'on' : ''}">Piercing no nariz</button>
      <button data-toggle="colar" class="${p.colar ? 'on' : ''}">Colar</button>
      <button data-toggle="sardas" class="${p.sardas ? 'on' : ''}">Sardinhas</button>
    </div>`;
}

// ---------------------------------------------------------------- avatar 3D importado (.glb)
function renderGlb() {
  const box = $('#glbPanel'); if (!box) return;
  const has = !!(S.avatar && S.avatar.custom);
  const parts = has ? S.avatar.customParts() : [];
  const fit = has && S.avatar.custom.fit;
  box.innerHTML = `
    <h2>Meu avatar 3D</h2>
    <p class="hint">${has ? 'Seu avatar importado está no palco. As roupas do closet são ajustadas ao corpo dele.' : 'Crie um avatar com a sua selfie (Avaturn ou MetaPerson) e importe o arquivo <b>.glb</b> aqui.'}</p>
    <div class="seg" style="flex-wrap:wrap">
      <button class="btn ${has ? '' : 'primary'}" id="glb-pick">${has ? '🔄 Trocar o arquivo' : '📥 Importar meu avatar (.glb)'}</button>
      ${has ? '<button class="btn" id="glb-flip">↩️ Virar de frente</button><button class="btn danger" id="glb-del">Voltar ao bonequinho</button>' : ''}
    </div>
    ${fit ? `<p class="hint">Medidas lidas do modelo (cm): busto ${fit.busto}, cintura ${fit.cintura}, quadril ${fit.quadril}, ombros ${fit.ombros}</p>` : ''}
    ${parts.length ? `<details class="tips"><summary>Partes do avatar (${parts.length})</summary>
      <p class="hint">Desmarque o que quiser esconder. As partes de roupa somem sozinhas quando você veste algo do closet.</p>
      ${parts.map((q, i) => `<label class="field" style="flex-direction:row;align-items:center;gap:10px"><input type="checkbox" data-part="${i}" ${q.hidden ? '' : 'checked'}><span>${esc(q.name)}${q.clothes ? ' 👗' : ''}</span></label>`).join('')}
    </details>` : ''}`;
}
async function loadGlbFile(buf, saved) {
  if (!S.avatar) throw new Error('3D indisponível');
  await S.avatar.setCustomModel(buf, saved);
  renderGlb();
}
$('#glbPanel').addEventListener('click', async e => {
  if (e.target.closest('#glb-pick')) return $('#glbInput').click();
  if (e.target.closest('#glb-flip')) { S.avatar.flipCustom(); return; }
  if (e.target.closest('#glb-del')) {
    S.avatar.clearCustomModel(); await db.setKV('avatarGlb', null); await db.setKV('avatarParts', null);
    renderGlb(); toast('Voltei ao bonequinho'); return;
  }
});
$('#glbPanel').addEventListener('change', async e => {
  const i = e.target.dataset.part; if (i == null || !S.avatar) return;
  const q = S.avatar.customParts()[+i];
  S.avatar.setPartHidden(q.name, !e.target.checked);
  await db.setKV('avatarParts', S.avatar.hiddenPartsList());
});
$('#glbInput').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('Abrindo seu avatar…');
  try {
    const buf = await f.arrayBuffer();
    await loadGlbFile(buf.slice(0), null);
    await db.setKV('avatarGlb', new Blob([buf], { type: 'model/gltf-binary' }));
    await db.setKV('avatarParts', null);
    toast('Avatar importado 💖');
  } catch (err) {
    console.error(err); toast('Não consegui abrir esse arquivo 😢 Precisa ser .glb');
  }
});
async function restoreGlb() {
  try {
    const blob = await db.getKV('avatarGlb');
    if (!blob || !S.avatar) return;
    await loadGlbFile(await blob.arrayBuffer(), await db.getKV('avatarParts'));
  } catch (err) { console.error(err); }
}
function profileChanged() { saveProfile(); if (S.avatar) S.avatar.setProfile(S.profile); }
$('#pf-nome').addEventListener('input', e => { S.profile.nome = e.target.value; saveProfile(); });
$('#medidas').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return;
  let v = parseFloat(e.target.value); if (isNaN(v)) return;
  const m = MEDIDAS.find(x => x.k === k);
  if (e.target.type === 'number' && (v < m.min || v > m.max)) { if (v < m.min - 0.001 && String(v).length >= String(m.min).length) v = m.min; else return; }
  S.profile[k] = Math.max(m.min, Math.min(m.max, v));
  $$(`[data-k="${k}"]`, $('#medidas')).forEach(inp => { if (inp !== e.target) inp.value = S.profile[k]; });
  profileChanged();
});
$('#caracs').addEventListener('click', e => {
  const sw = e.target.closest('[data-sw] button'), sg = e.target.closest('[data-seg] button'), tg = e.target.closest('[data-toggle]');
  if (sw) { const k = sw.parentElement.dataset.sw; S.profile[k] = sw.dataset.v; $$('button', sw.parentElement).forEach(b => b.classList.toggle('on', b === sw)); }
  else if (sg) { const k = sg.parentElement.dataset.seg; const v = sg.dataset.v; S.profile[k] = k === 'cabeloTextura' ? +v : v; $$('button', sg.parentElement).forEach(b => b.classList.toggle('on', b === sg)); }
  else if (tg) { const k = tg.dataset.toggle; S.profile[k] = !S.profile[k]; tg.classList.toggle('on', !!S.profile[k]); }
  else return;
  profileChanged();
});

// controles do palco
$('#stage').addEventListener('click', e => {
  const t = e.target.closest('[data-turn]');
  if (t && S.avatar) { S.avatar.turnTo({ front: 0, side: Math.PI / 2, back: Math.PI }[t.dataset.turn]); $('#autoBtn').classList.remove('on'); }
});
$('#autoBtn').addEventListener('click', e => { if (!S.avatar) return; const on = !S.avatar.auto; S.avatar.setAuto(on); e.currentTarget.classList.toggle('on', on); });
$('#zoomIn').addEventListener('click', () => S.avatar && S.avatar.setZoom(S.avatar.zoom * 1.2));
$('#zoomOut').addEventListener('click', () => S.avatar && S.avatar.setZoom(S.avatar.zoom / 1.2));

// ---------------------------------------------------------------- LOOKS
function thumbHTML(it, on, extra = '') {
  return `<button class="thumb ${on ? 'on' : ''} ${it.status !== 'limpa' ? 'sujo' : ''}" data-id="${it.id}" ${extra} title="${esc(it.name)}">
    <img src="${imgUrl(it)}" alt="${esc(it.name)}">${it.status !== 'limpa' ? `<span class="badge">${STATUS.find(s => s.id === it.status).emoji}</span>` : ''}</button>`;
}
function renderLooks() {
  $('#slotRows').innerHTML = SLOTS.map(s => {
    const list = S.items.filter(i => catById(i.category).slot === s.id);
    return `<div class="slot-row"><h3>${s.nome} <small>${list.length ? '' : 'nenhuma peça ainda'}</small></h3>
      <div class="hscroll" data-slot="${s.id}">
        <button class="thumb none ${S.outfit[s.id] ? '' : 'on'}" data-none="1">nada</button>
        ${list.map(it => thumbHTML(it, S.outfit[s.id] === it.id)).join('')}
      </div></div>`;
  }).join('');
  const L = S.looks;
  $('#savedLooks').innerHTML = L.length ? L.map(l => {
    const items = l.itemIds.map(byId).filter(Boolean);
    return `<div class="look-card" data-look="${l.id}">
      <div class="nm">${esc(l.name)}<small>${items.length} peça${items.length === 1 ? '' : 's'}</small></div>
      <div class="pics">${items.map(it => `<span class="thumb ${it.status !== 'limpa' ? 'sujo' : ''}"><img src="${imgUrl(it)}" alt=""></span>`).join('')}</div>
      <button class="btn small" data-act="day" title="Usar num dia">📅</button>
      <button class="btn small" data-act="del" title="Excluir">🗑️</button>
    </div>`;
  }).join('') : '<p class="hint">Monte um look aí em cima e toque em “Salvar look”. Ele aparece aqui pra você usar de novo.</p>';
}
$('#slotRows').addEventListener('click', e => {
  const row = e.target.closest('[data-slot]'); if (!row) return;
  const slot = row.dataset.slot;
  if (e.target.closest('[data-none]')) { delete S.outfit[slot]; saveOutfit(); applyOutfit(); renderLooks(); return; }
  const t = e.target.closest('.thumb[data-id]'); if (t) toggleWear(slot, t.dataset.id);
});
$('#clearLook').addEventListener('click', () => { S.outfit = {}; saveOutfit(); applyOutfit(); renderLooks(); });
const outfitIds = () => Object.values(S.outfit).filter(id => byId(id));
$('#saveLook').addEventListener('click', async () => {
  const ids = outfitIds();
  if (!ids.length) { toast('Vista alguma peça no avatar primeiro 💁‍♀️'); return; }
  const name = await promptSheet('Salvar look', 'Nome do look', `Look ${S.looks.length + 1}`);
  if (!name) return;
  const look = { id: uid(), name, itemIds: ids, createdAt: Date.now() };
  await db.put('looks', look); S.looks.unshift(look); renderLooks(); toast('Look salvo ✨');
});
$('#pickDay').addEventListener('click', () => {
  const ids = outfitIds();
  if (!ids.length) { toast('Vista alguma peça no avatar primeiro 💁‍♀️'); return; }
  chooseDay(ids);
});
function chooseDay(ids, name) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i));
  openSheet(`<button class="x" data-close>✕</button><h2>Qual dia?</h2>
    <div class="seg" style="flex-direction:column;align-items:stretch" id="dayList">${days.map(d => {
    const iso = isoDate(d); const has = S.plan[iso] && S.plan[iso].itemIds.length;
    return `<button data-d="${iso}" style="text-align:left;padding:10px 14px;border-radius:16px">${i18nHoje(d)} ${has ? '<small>(já tem look — vai trocar)</small>' : ''}</button>`;
  }).join('')}</div>`, sh => {
    $('#dayList', sh).addEventListener('click', async e => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      S.plan[b.dataset.d] = { itemIds: ids, name: name || null, used: false }; await savePlan();
      closeSheet(); toast('Look marcado! 📅'); render();
    });
  });
}
const i18nHoje = (d) => (isoDate(d) === todayIso() ? 'Hoje · ' : isoDate(d) === isoDate(addDays(new Date(), 1)) ? 'Amanhã · ' : '') + fmtDay(d);
$('#savedLooks').addEventListener('click', async e => {
  const c = e.target.closest('[data-look]'); if (!c) return;
  const look = S.looks.find(l => l.id === c.dataset.look); if (!look) return;
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'day') { chooseDay(look.itemIds.filter(byId), look.name); return; }
  if (act === 'del') {
    if (await confirmSheet('Excluir look?', `"${look.name}" será removido (as peças continuam no closet).`, 'Excluir')) {
      await db.del('looks', look.id); S.looks = S.looks.filter(l => l.id !== look.id); renderLooks();
    }
    return;
  }
  wearIds(look.itemIds); renderLooks(); window.scrollTo(0, 0); $('#main').scrollTop = 0; toast(`Vestindo: ${look.name}`);
});

// ---------------------------------------------------------------- LAVANDERIA
function laundryBuckets() {
  const buckets = [
    ...GRUPOS.map(g => ({ id: g.id, nome: g.nome, emoji: g.emoji, dica: g.dica, cls: g.id === 'brancas' ? 'branca' : g.id === 'pretas' ? 'preta' : '', test: i => !i.delicate && i.group === g.id })),
    { id: 'delicadas', nome: 'Delicadas', emoji: '🫧', dica: 'à mão ou no saquinho, sabão neutro', cls: '', test: i => !!i.delicate },
  ];
  return buckets;
}
function renderLaundry() {
  // urgências: looks dos próximos dias com peça não pronta
  const urgent = [];
  for (let i = 0; i < 5; i++) {
    const d = addDays(new Date(), i), iso = isoDate(d), p = S.plan[iso];
    if (!p || p.used) continue;
    const bad = p.itemIds.map(byId).filter(it => it && it.status !== 'limpa');
    if (bad.length) urgent.push({ d, bad });
  }
  $('#laundryUrgent').innerHTML = urgent.length ? `<div class="urgent"><h3>⏰ Precisa estar limpinha logo!</h3>${urgent.map(u =>
    `<p><b>${i18nHoje(u.d)}</b>: ${u.bad.map(b => `${STATUS.find(s => s.id === b.status).emoji} ${esc(b.name)}`).join(', ')}</p>`).join('')}</div>` : '';

  $('#laundryGroups').innerHTML = laundryBuckets().map(b => {
    const mine = S.items.filter(b.test);
    const sujas = mine.filter(i => i.status === 'suja'), lav = mine.filter(i => i.status === 'lavando');
    return `<div class="gcard ${b.cls}" data-bucket="${b.id}">
      <header><h3>${b.emoji} ${b.nome}</h3><span class="cnt">${sujas.length + lav.length}</span></header>
      <div class="tip">${esc(b.dica)}</div>
      ${sujas.length ? `<div class="sub">🧺 Pra lavar</div><div class="hscroll">${sujas.map(it => thumbHTML(it, false)).join('')}</div>` : ''}
      ${lav.length ? `<div class="sub">🫧 Lavando</div><div class="hscroll">${lav.map(it => thumbHTML(it, false)).join('')}</div>` : ''}
      ${!sujas.length && !lav.length ? `<p class="hint" style="margin:6px 0 0">Nada pra lavar aqui 🎉</p>` : ''}
      <div class="row-actions" style="margin-bottom:0">
        ${sujas.length ? `<button class="btn yellow" data-act="start">🫧 Colocar na máquina (${sujas.length})</button>` : ''}
        ${lav.length ? `<button class="btn primary" data-act="done">✨ Secou! Tá limpa (${lav.length})</button>` : ''}
      </div></div>`;
  }).join('');
}
$('#laundryGroups').addEventListener('click', async e => {
  const t = e.target.closest('.thumb[data-id]'); if (t) { openItem(t.dataset.id); return; }
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  const b = laundryBuckets().find(x => x.id === btn.closest('[data-bucket]').dataset.bucket);
  const mine = S.items.filter(b.test);
  const [from, to] = btn.dataset.act === 'start' ? ['suja', 'lavando'] : ['lavando', 'limpa'];
  const list = mine.filter(i => i.status === from);
  for (const it of list) { it.status = to; await saveItem(it); }
  renderLaundry(); renderStats();
  toast(to === 'lavando' ? `🫧 ${list.length} peça(s) na máquina` : `✨ ${list.length} peça(s) limpinhas de volta no closet`);
});
$('#markDirty').addEventListener('click', () => {
  const clean = S.items.filter(i => i.status === 'limpa');
  if (!clean.length) { toast('Nenhuma peça pronta pra marcar'); return; }
  const sel = new Set();
  openSheet(`<button class="x" data-close>✕</button><h2>O que foi usado?</h2>
    <p class="hint">Toque nas peças que já estão sujas.</p>
    <div class="pick-grid" id="pk">${clean.map(it => `<button class="thumb" data-id="${it.id}"><img src="${imgUrl(it)}" alt=""></button>`).join('')}</div>
    <div class="row-actions"><button class="btn primary" id="pk-ok" disabled>🧺 Marcar pra lavar</button></div>`, sh => {
    $('#pk', sh).addEventListener('click', e => {
      const t = e.target.closest('[data-id]'); if (!t) return;
      sel.has(t.dataset.id) ? sel.delete(t.dataset.id) : sel.add(t.dataset.id);
      t.classList.toggle('on', sel.has(t.dataset.id));
      const ok = $('#pk-ok', sh); ok.disabled = !sel.size; ok.textContent = sel.size ? `🧺 Marcar ${sel.size} pra lavar` : '🧺 Marcar pra lavar';
    });
    $('#pk-ok', sh).addEventListener('click', async () => {
      for (const id of sel) { const it = byId(id); it.status = 'suja'; await saveItem(it); }
      closeSheet(); render(); toast(`🧺 ${sel.size} peça(s) pra lavar`);
    });
  });
});

// ---------------------------------------------------------------- SEMANA
function renderWeek() {
  const start = addDays(new Date(), S.weekOffset * 7);
  const end = addDays(start, 6);
  const f = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
  $('#weekTitle').textContent = S.weekOffset === 0 ? 'Próximos 7 dias' : `${f(start)} a ${f(end)}`;
  const today = todayIso();
  $('#weekDays').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i), iso = isoDate(d), p = S.plan[iso];
    const items = p ? p.itemIds.map(byId).filter(Boolean) : [];
    const bad = items.filter(it => it.status !== 'limpa');
    const past = iso < today;
    return `<div class="day ${iso === today ? 'hoje' : ''}" data-iso="${iso}">
      <header><h3>${DIAS_LONGO[d.getDay()]}</h3><small>${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}${iso === today ? ' · hoje' : ''}</small></header>
      ${items.length ? `<div class="pics">${items.map(it => thumbHTML(it, false)).join('')}</div>` : '<div class="none">Nada planejado ainda 💭</div>'}
      ${p && p.used ? '<div class="ok">✅ Já usei! Peças foram pra lavar.</div>'
        : items.length ? (bad.length ? `<div class="warn">⚠️ ${bad.length === 1 ? 'Uma peça ainda não está pronta' : bad.length + ' peças ainda não estão prontas'}: ${bad.map(b => esc(b.name)).join(', ')}</div>` : (past ? '' : '<div class="ok">✨ Tudo limpinho e pronto!</div>')) : ''}
      <div class="row-actions" style="margin-bottom:0">
        <button class="btn small" data-act="choose" style="font-size:13px;padding:6px 11px">${items.length ? 'Trocar look' : 'Escolher look'}</button>
        ${items.length ? '<button class="btn small" data-act="wear" style="font-size:13px;padding:6px 11px">✨ Ver no avatar</button>' : ''}
        ${items.length && !(p && p.used) && iso <= today ? '<button class="btn small yellow" data-act="used" style="font-size:13px;padding:6px 11px">Usei! 🧺</button>' : ''}
        ${items.length ? '<button class="btn small ghost" data-act="clear" style="font-size:13px;padding:6px 11px">Limpar</button>' : ''}
      </div></div>`;
  }).join('');
}
$('#weekPrev').addEventListener('click', () => { S.weekOffset = Math.max(0, S.weekOffset - 1); renderWeek(); });
$('#weekNext').addEventListener('click', () => { S.weekOffset = Math.min(8, S.weekOffset + 1); renderWeek(); });
$('#weekDays').addEventListener('click', async e => {
  const th = e.target.closest('.thumb[data-id]'); if (th) { openItem(th.dataset.id); return; }
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  const iso = btn.closest('[data-iso]').dataset.iso;
  const act = btn.dataset.act;
  if (act === 'clear') { delete S.plan[iso]; await savePlan(); renderWeek(); return; }
  if (act === 'wear') { wearIds(S.plan[iso].itemIds); showTab('looks'); return; }
  if (act === 'used') {
    const p = S.plan[iso];
    for (const id of p.itemIds) { const it = byId(id); if (!it) continue; it.status = 'suja'; it.wornCount = (it.wornCount || 0) + 1; it.lastWorn = iso; await saveItem(it); }
    p.used = true; await savePlan(); render(); toast('🧺 Peças marcadas pra lavar'); return;
  }
  if (act === 'choose') {
    const cur = outfitIds();
    openSheet(`<button class="x" data-close>✕</button><h2>Look de ${esc(fmtDay(fromIso(iso)))}</h2>
      <div class="seg" style="flex-direction:column;align-items:stretch" id="lk">
        ${cur.length ? `<button data-pick="__cur" style="text-align:left;padding:10px 14px;border-radius:16px">✨ O look que está no avatar agora</button>` : ''}
        ${S.looks.map(l => `<button data-pick="${l.id}" style="text-align:left;padding:10px 14px;border-radius:16px">💖 ${esc(l.name)} <small>(${l.itemIds.length} peças)</small></button>`).join('')}
      </div>
      ${!cur.length && !S.looks.length ? '<p class="hint">Você ainda não montou nenhum look. Vá na aba <b>Looks</b>, vista o avatar e salve!</p>' : ''}
      <div class="row-actions"><button class="btn" id="lk-new">✨ Montar um novo agora</button></div>`, sh => {
      $('#lk', sh).addEventListener('click', async ev => {
        const b = ev.target.closest('[data-pick]'); if (!b) return;
        const look = b.dataset.pick === '__cur' ? { itemIds: cur, name: null } : S.looks.find(l => l.id === b.dataset.pick);
        S.plan[iso] = { itemIds: look.itemIds.filter(byId), name: look.name || null, used: false }; await savePlan();
        closeSheet(); renderWeek();
      });
      $('#lk-new', sh).addEventListener('click', () => { closeSheet(); showTab('looks'); toast('Monte o look e toque em “📅 Usar num dia”'); });
    });
  }
});

// ---------------------------------------------------------------- modo teste (peças de exemplo)
async function startDemo() {
  if (S.items.some(i => i.demo)) { toast('O modo teste já está ligado'); return; }
  toast('Carregando exemplos…');
  let list;
  try { list = await (await fetch('demo/demo.json')).json(); }
  catch { toast('Preciso de internet pra carregar os exemplos 😢'); return; }
  const made = [];
  let k = 0;
  for (const m of list) {
    const { img, ...rest } = m;
    const blob = await (await fetch(img)).blob();
    const it = { ...rest, id: uid(), createdAt: Date.now() + k++, image: blob, demo: true };
    if (it.name === 'Camiseta preta' || it.name === 'Calça jeans') { it.status = 'suja'; it.wornCount = 2; it.lastWorn = todayIso(); }
    if (it.name === 'Shorts bege') it.status = 'lavando';
    if (it.name === 'Blusa amarela') it.wornCount = 3;
    await db.put('items', it); S.items.push(it); made.push(it);
  }
  const by = (n) => made.find(i => i.name === n)?.id;
  const lookIds = [by('Blusa rosa'), by('Calça jeans'), by('Sapato vermelho')].filter(Boolean);
  const look = { id: uid(), name: 'Look de exemplo', itemIds: lookIds, createdAt: Date.now(), demo: true };
  await db.put('looks', look); S.looks.unshift(look);
  const d1 = isoDate(addDays(new Date(), 1)), d2 = isoDate(addDays(new Date(), 2));
  if (!S.plan[d1]) S.plan[d1] = { itemIds: lookIds, name: 'Look de exemplo', used: false, demo: true };
  if (!S.plan[d2]) S.plan[d2] = { itemIds: [by('Vestido verde'), by('Sapato vermelho')].filter(Boolean), name: 'Passeio', used: false, demo: true };
  await savePlan();
  if (!Object.keys(S.outfit).length) { for (const id of lookIds) { const sl = catById(byId(id).category).slot; if (sl) S.outfit[sl] = id; } saveOutfit(); }
  applyOutfit(); showTab('closet'); toast('🧪 Modo teste ligado! Dê uma volta pelas abas');
}
async function stopDemo() {
  const ok = await confirmSheet('Sair do modo teste?', 'As peças de exemplo, o look e os dias de exemplo serão apagados. Suas peças de verdade continuam.', 'Apagar exemplos');
  if (!ok) return;
  const ids = new Set(S.items.filter(i => i.demo).map(i => i.id));
  for (const id of ids) await db.del('items', id);
  S.items = S.items.filter(i => !ids.has(i.id));
  for (const l of S.looks.filter(l => l.demo)) await db.del('looks', l.id);
  S.looks = S.looks.filter(l => !l.demo);
  for (const l of S.looks) { const n = l.itemIds.filter(x => !ids.has(x)); if (n.length !== l.itemIds.length) { l.itemIds = n; await db.put('looks', l); } }
  for (const k of Object.keys(S.plan)) {
    if (S.plan[k].demo) delete S.plan[k];
    else S.plan[k].itemIds = S.plan[k].itemIds.filter(x => !ids.has(x));
  }
  await savePlan();
  for (const sl of Object.keys(S.outfit)) if (ids.has(S.outfit[sl])) delete S.outfit[sl];
  saveOutfit(); applyOutfit(); showTab('closet'); toast('Exemplos apagados 🧹');
}
document.addEventListener('click', e => {
  if (e.target.closest('#demo-go')) startDemo();
  else if (e.target.closest('#demo-off')) stopDemo();
});

// ---------------------------------------------------------------- menu / backup
$('#menuBtn').addEventListener('click', async () => {
  const last = await db.getKV('lastBackup');
  openSheet(`<button class="x" data-close>✕</button><h2>Meu Closet</h2>
    <p class="hint">Tudo fica guardado só neste aparelho. Faça um backup de vez em quando — principalmente antes de trocar de celular ou limpar o navegador.<br>${last ? `Último backup: ${new Date(last).toLocaleString('pt-BR')}` : 'Você ainda não fez backup.'}</p>
    <div class="row-actions" style="flex-direction:column;align-items:stretch">
      <button class="btn primary" id="bk-out">💾 Fazer backup (salvar no Drive/Arquivos)</button>
      <button class="btn" id="bk-in">📂 Restaurar de um backup</button>
      <button class="btn yellow" id="bk-demo">🧪 ${S.items.some(i => i.demo) ? 'Sair do modo teste' : 'Modo teste (peças de exemplo)'}</button>
      <button class="btn danger" id="bk-wipe">🗑️ Apagar tudo e recomeçar</button>
    </div>
    <p class="hint">Dica: para instalar como app, abra no navegador do celular e use “Adicionar à tela inicial”.</p>`, sh => {
    sh.insertAdjacentHTML('beforeend', '<button class="btn ghost" id="inst-again" style="width:100%">📲 Mostrar como instalar de novo</button>');
    $('#inst-again', sh).addEventListener('click', async () => { await db.setKV('installDismissed', false); closeSheet(); showTab('closet'); renderInstall(); });
    $('#bk-out', sh).addEventListener('click', async () => {
      try {
        const text = await exportBackup();
        const fname = `meu-closet-backup-${todayIso()}.json`;
        const blob = new Blob([text], { type: 'application/json' });
        const file = new File([blob], fname, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'Backup do Meu Closet' }); }
          catch (err) { if (err && err.name === 'AbortError') return; throw err; }
          await db.setKV('lastBackup', Date.now()); toast('Backup salvo ✅'); closeSheet(); return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        await db.setKV('lastBackup', Date.now()); toast('Backup baixado ✅'); closeSheet();
      } catch (err) { console.error(err); toast('Não consegui fazer o backup 😢'); }
    });
    $('#bk-in', sh).addEventListener('click', () => $('#importInput').click());
    $('#bk-demo', sh).addEventListener('click', () => { const on = S.items.some(i => i.demo); closeSheet(); on ? stopDemo() : startDemo(); });
    $('#bk-wipe', sh).addEventListener('click', async () => {
      closeSheet();
      if (!(await confirmSheet('Apagar tudo?', 'Todas as peças, looks e medidas serão apagados deste aparelho. Isso não dá pra desfazer.', 'Apagar tudo'))) return;
      await wipeAll(); S.avatar && S.avatar.clearCustomModel(); await loadAll(); S.avatar && S.avatar.setProfile(S.profile); applyOutfit(); render(); toast('Tudo limpinho');
    });
  });
});
$('#importInput').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    await importBackup(await f.text()); await loadAll();
    if (S.avatar) { S.avatar.setProfile(S.profile); } applyOutfit(); closeSheet(); render(); toast('Backup restaurado 💖');
  } catch (err) { console.error(err); toast(err.message || 'Arquivo inválido'); }
});

$('#tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { buzz(8); showTab(b.dataset.tab); } });

// ---------------------------------------------------------------- instalar como app
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; renderInstall(); });
async function renderInstall() {
  const box = $('#installCard'); if (!box) return;
  const hide = await db.getKV('installDismissed', false);
  if (isStandalone() || hide || !(location.protocol === 'https:' || location.hostname === 'localhost')) { box.innerHTML = ''; return; }
  const ios = isIOS();
  box.innerHTML = `<div class="install"><span style="font-size:26px">📲</span>
    <div class="t">${ios ? 'Instale como app: toque em <b>Compartilhar</b> ⬆️ e depois em <b>Adicionar à Tela de Início</b>.' : 'Instale na tela inicial pra abrir como app, em tela cheia.'}</div>
    ${!ios && installEvt ? '<button class="btn yellow" id="inst-go">Instalar</button>' : ''}
    <button class="x2" id="inst-x" aria-label="Fechar">✕</button></div>`;
  const go = $('#inst-go', box);
  if (go) go.addEventListener('click', async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => { }); installEvt = null; renderInstall(); });
  $('#inst-x', box).addEventListener('click', async () => { await db.setKV('installDismissed', true); renderInstall(); });
}

// peças que a Claude recortou e colocou no repositório (pasta pecas/): entram uma vez só no seu closet
async function seedPecas() {
  let list;
  try { list = await (await fetch('pecas/pecas.json', { cache: 'no-cache' })).json(); } catch { return; }
  const done = new Set(await db.getKV('seeded', []));
  let n = 0, upd = 0;
  for (const m of list) {
    if (done.has(m.key)) {
      // a Claude corrigiu algo da peça (rev maior): atualiza só os dados, sem mexer em status/uso
      const ex = S.items.find(i => i.seedKey === m.key);
      if (ex && (m.rev || 0) > (ex.seedRev || 0)) {
        const { img, key, rev, status, wornCount, lastWorn, ...rest } = m;
        Object.assign(ex, rest, { seedRev: rev });
        try { await db.put('items', ex); upd++; } catch (e) { console.warn(e); }
      }
      continue;
    }
    try {
      const { img, key, rev, ...rest } = m;
      const blob = await (await fetch(img)).blob();
      const it = { ...rest, id: uid(), createdAt: Date.now() + n, image: blob, seedKey: key, seedRev: rev || 0 };
      await db.put('items', it); S.items.push(it); done.add(key); n++;
    } catch (e) { console.warn('peça', m.key, e); }
  }
  if (upd) render();
  if (n) { await db.setKV('seeded', [...done]); render(); toast(n === 1 ? '👕 1 peça nova no seu closet' : `👕 ${n} peças novas no seu closet`); }
}

// ---------------------------------------------------------------- início
(async function init() {
  await loadAll();
  showTab('closet');
  initAvatar();
  seedPecas();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  window.__closet = S; // facilita testes
  renderInstall();
  if (new URLSearchParams(location.search).get('add') === '1') { history.replaceState(null, '', location.pathname); addSheet(); }
  else {
    const last = await db.getKV('lastBackup');
    if (S.items.length >= 5 && (!last || Date.now() - last > 14 * 864e5)) setTimeout(() => toast('💾 Faz tempo sem backup — toque no ⚙️'), 1800);
  }
})();
