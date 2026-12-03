'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MOMENTOS = [['entrada', 'Entrada'], ['ato', 'Ato penitencial'], ['gloria', 'Glória'], ['salmo', 'Salmo'], ['aclamacao', 'Aclamação'], ['ofertorio', 'Ofertório'], ['santo', 'Santo'], ['cordeiro', 'Cordeiro'], ['comunhao', 'Comunhão'], ['acao', 'Ação de graças'], ['final', 'Final'], ['maria', 'Mariano'], ['adoracao', 'Adoração']];
const MOM = Object.fromEntries(MOMENTOS);
const TEMPO_KEYS = ['advento', 'natal', 'quaresma', 'pascoa', 'comum'];
const API = 'https://liturgia.up.railway.app/v2/';

/* ---------- armazenamento no aparelho ---------- */
const store = {
  db: null, mem: {},
  async open() {
    try {
      this.db = await new Promise((ok, no) => {
        const r = indexedDB.open('cifras-missa', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
      });
    } catch (e) { this.db = null; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  },
  async get(k) {
    if (this.db) try {
      const v = await new Promise((ok, no) => { const r = this.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      if (v !== undefined) return v;
    } catch (e) { }
    try { const v = localStorage.getItem('cm:' + k); if (v) return JSON.parse(v); } catch (e) { }
    return this.mem[k];
  },
  async set(k, v) {
    this.mem[k] = v;
    if (this.db) try {
      await new Promise((ok, no) => { const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); });
      return;
    } catch (e) { }
    try { localStorage.setItem('cm:' + k, JSON.stringify(v)); } catch (e) { }
  }
};

let S = { songs: [], sets: {}, prefs: { font: 20, vel: 30, tema: 'light', bemol: false, v: 2 } };
const save = () => store.set('state', S);
const songById = id => S.songs.find(s => s.id === id);
const hoje = () => { const n = new Date(); return D(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
let cur = hoje();

/* ---------- acordes ---------- */
const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const IDX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11, 'B#': 0 };
const CH = /^([A-G][#b]?)((?:maj|min|dim|aug|sus|add|m|M|º|°|\+|-|\d|#|b|\(|\)|,)*)(?:\/([A-G][#b]?))?$/;
const FILL = /^(\||\/|-|x\d+|\(?\d+x\)?|\(|\)|intro:?|final:?|solo:?|refr[aã]o:?)$/i;
function parseTok(t) {
  let m = CH.exec(t); if (m) return { pre: '', m, pos: '' };
  const a = /^(\(?)(.*?)(\)?)$/.exec(t); m = a && CH.exec(a[2]);
  return m ? { pre: a[1], m, pos: a[3] } : null;
}
function isChordLine(line) {
  const toks = line.trim().split(/\s+/).filter(Boolean); if (!toks.length) return false;
  let n = 0; for (const t of toks) { if (parseTok(t)) n++; else if (!FILL.test(t)) return false; }
  return n > 0;
}
const nota = (r, n, fl) => (fl ? FL : SH)[(IDX[r] + n + 120) % 12];
function trTok(t, n, fl) {
  const p = parseTok(t); if (!p) return t;
  return p.pre + nota(p.m[1], n, fl) + (p.m[2] || '') + (p.m[3] ? '/' + nota(p.m[3], n, fl) : '') + p.pos;
}
function trLine(line, n, fl) {
  let out = '', debt = 0, m; const re = /(\s+)|(\S+)/g;
  while ((m = re.exec(line))) {
    if (m[1]) {
      let sp = m[1];
      if (debt > 0) { const cut = Math.min(debt, sp.length - 1); sp = sp.slice(cut); debt -= cut; }
      else if (debt < 0) { sp += ' '.repeat(-debt); debt = 0; }
      out += sp;
    } else { const t = trTok(m[2], n, fl); debt += t.length - m[2].length; out += t; }
  }
  return out;
}
function sheetHtml(texto, n, fl) {
  return texto.split('\n').map(l => {
    if (isChordLine(l)) return '<span class="ch">' + esc(n || fl ? trLine(l, n, fl) : l) + '</span>';
    return esc(l).replace(/\[([^\]\s]+)\]/g, (a, c) => parseTok(c) ? '<span class="ch">[' + esc(trTok(c, n, fl)) + ']</span>' : a);
  }).join('\n');
}
function primeiroAcorde(texto) {
  for (const l of texto.split('\n')) {
    if (isChordLine(l)) { for (const t of l.trim().split(/\s+/)) if (parseTok(t)) return t; }
    const b = /\[([^\]\s]+)\]/.exec(l); if (b && parseTok(b[1])) return b[1];
  }
  return null;
}

/* ---------- leituras do dia ---------- */
const LE = {}, LEfail = {};
async function leit(k, force) {
  if (LE[k] && !force) return LE[k];
  if (!force) { const c = await store.get('leit:' + k); if (c) return (LE[k] = c); }
  const [y, m, d] = k.split('-').map(Number);
  const r = await fetch(`${API}?dia=${d}&mes=${m}&ano=${y}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(); if (!j || !j.leituras) throw new Error('formato');
  LE[k] = j; delete LEfail[k]; store.set('leit:' + k, j); return j;
}
function puxaLeit(k) {
  if (LE[k] || LEfail[k] === 'pend') return;
  LEfail[k] = 'pend';
  leit(k).then(() => render(), () => { LEfail[k] = 'erro'; if (rota() === 'leituras') render(); });
}
const corDe = L => { const c = L && String(L.cor || '').toLowerCase().trim(); return ['roxo', 'verde', 'branco', 'vermelho', 'rosa'].includes(c) ? c : null; };

/* ---------- telas ---------- */
const rota = () => (['hoje', 'musicas', 'leituras', 'ajustes'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'hoje');
const dataLonga = dt => { const s = dt.toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
function slots(info) {
  const a = [['entrada', 'Entrada'], ['ato', 'Ato penitencial']];
  if (info.gloria) a.push(['gloria', 'Glória']);
  a.push(['salmo', 'Salmo responsorial'], ['aclamacao', 'Aclamação ao Evangelho'], ['ofertorio', 'Apresentação das oferendas'], ['santo', 'Santo'], ['cordeiro', 'Cordeiro de Deus'], ['comunhao', 'Comunhão'], ['acao', 'Ação de graças'], ['final', 'Final']);
  return a;
}
function datebar() {
  return `<div class="datebar"><button data-act="dia-" aria-label="Dia anterior">‹</button>
  <input type="date" id="dt" value="${dkey(cur)}" aria-label="Data da missa">
  <button data-act="dia+" aria-label="Dia seguinte">›</button><button data-act="dia-hoje">Hoje</button><button data-act="dia-dom">Domingo</button></div>`;
}
function litCard(info, L) {
  const nome = (L && L.liturgia) || info.nome, cor = corDe(L) || info.cor;
  return `<div class="card lit"><span class="eyebrow">${esc(info.tempo)} · cor ${esc(cor)}</span>
  <h1>${esc(nome)}</h1><span class="meta">${esc(dataLonga(cur))}</span>
  <div class="pills"><span class="pill">${info.domingo || info.rank === 'sol' ? 'Domingos: Ano ' + info.anoDom : 'Dias de semana: Ano ' + esc(info.anoFeria)}</span>
  <span class="pill ${info.gloria ? 'on' : 'no'}">Glória</span><span class="pill ${info.aleluia ? 'on' : 'no'}">Aleluia</span>
  ${info.seq ? `<span class="pill on">Sequência ${info.seq}</span>` : ''}</div>
  ${info.semMissa ? '<span class="meta">Hoje não há missa: Celebração da Paixão do Senhor, sem canto de entrada nem instrumentos festivos.</span>' : ''}</div>`;
}
function vHoje() {
  const k = dkey(cur), info = litInfo(cur), L = LE[k], set = S.sets[k] || {};
  puxaLeit(k);
  const sal = L && Array.isArray(L.leituras.salmo) && L.leituras.salmo[0];
  const rows = slots(info).map(([sk, lbl]) => {
    const s = songById(set[sk]);
    let hint = '';
    if (sk === 'salmo' && sal) hint = `${sal.referencia || ''}${sal.refrao ? ' · ' + sal.refrao : ''}`;
    if (sk === 'aclamacao' && !info.aleluia) hint = 'Sem Aleluia na Quaresma: use outra aclamação';
    if (sk === 'gloria' && info.season === 'advento') hint = '';
    return `<li class="slot"><button class="main" data-act="slot" data-k="${sk}"><span class="lbl">${esc(lbl)}</span>
      <span class="tit ${s ? '' : 'empty'}">${s ? esc(s.titulo) : 'Escolher música'}</span>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</button>
      ${s ? `<button data-act="trocar" data-k="${sk}">Trocar</button>` : ''}</li>`;
  }).join('');
  const tem = slots(info).some(([sk]) => songById(set[sk]));
  return `${datebar()}${litCard(info, L)}
  <div class="row"><h2 class="grow">Roteiro da missa</h2>${tem ? '<button class="pri" data-act="tocar-missa">Tocar a missa</button>' : ''}</div>
  ${info.gloria ? '' : '<p class="note" style="margin:0">Sem Glória nesta celebração.</p>'}
  <ul class="list">${rows}</ul>`;
}

let fM = '', fT = '', q = '';
function listaMusicas() {
  const nq = q.trim().toLowerCase();
  const l = S.songs.filter(s => (!nq || (s.titulo + ' ' + (s.obs || '')).toLowerCase().includes(nq))
    && (!fM || (fM === '_sem' ? !s.momentos.length : s.momentos.includes(fM)))
    && (!fT || !s.tempos.length || s.tempos.includes(fT)))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt'));
  if (!l.length) return `<p class="meta">${S.songs.length ? 'Nenhuma música com esse filtro.' : 'Ainda não há músicas. Toque em Importar arquivos.'}</p>`;
  return '<ul class="list">' + l.map(s => `<li><button class="song" data-act="abrir" data-id="${s.id}"><b>${esc(s.titulo)}${s.exemplo ? '<span class="badge">exemplo</span>' : ''}</b>
    <span class="pills">${s.momentos.map(m => `<span class="pill">${esc(MOM[m] || m)}</span>`).join('') || '<span class="pill">Sem classificar</span>'}${s.tempos.map(t => `<span class="pill on">${esc(TEMPOS[t])}</span>`).join('')}</span></button></li>`).join('') + '</ul>';
}
function vMusicas() {
  const chip = (v, t, on, act) => `<button data-act="${act}" data-v="${v}" aria-pressed="${on}">${esc(t)}</button>`;
  return `<div class="row"><h1 class="grow">Músicas <span class="meta">(${S.songs.length})</span></h1></div>
  <div class="row"><button class="pri grow" data-act="importar">Importar arquivos</button><button class="grow" data-act="nova">Nova música</button></div>
  <p class="note" style="margin:0">Aceita PDF, Word (.docx) e texto. Cada arquivo vira uma música.</p>
  <input type="search" id="mu-busca" placeholder="Buscar pelo título" value="${esc(q)}" aria-label="Buscar música">
  <div class="chips">${chip('', 'Todas', fM === '', 'f-mom')}${chip('_sem', 'Sem classificar', fM === '_sem', 'f-mom')}${MOMENTOS.map(([k, t]) => chip(k, t, fM === k, 'f-mom')).join('')}</div>
  <div class="chips">${chip('', 'Qualquer tempo', fT === '', 'f-tempo')}${TEMPO_KEYS.map(k => chip(k, TEMPOS[k], fT === k, 'f-tempo')).join('')}</div>
  <div id="mu-lista">${listaMusicas()}</div>`;
}
function bloco(tit, arr, salmo) {
  if (!Array.isArray(arr) || !arr.length) return '';
  return arr.map((x, i) => `<div class="card reading"><h3>${esc(tit)}${arr.length > 1 ? ' (opção ' + (i + 1) + ')' : ''} · ${esc(x.referencia || '')}</h3>
    ${x.titulo ? `<p><b>${esc(x.titulo)}</b></p>` : ''}${salmo && x.refrao ? `<p class="refrao">${esc(x.refrao)}</p>` : ''}<p>${esc(x.texto || '')}</p></div>`).join('');
}
function vLeituras() {
  const k = dkey(cur), info = litInfo(cur), L = LE[k];
  puxaLeit(k);
  let corpo;
  if (L) {
    const le = L.leituras, an = L.antifonas || {};
    corpo = `${an.entrada ? `<div class="card reading"><h3>Antífona de entrada</h3><p>${esc(an.entrada)}</p></div>` : ''}
    ${bloco('Primeira leitura', le.primeiraLeitura)}${bloco('Salmo', le.salmo, true)}${bloco('Segunda leitura', le.segundaLeitura)}${bloco('Evangelho', le.evangelho)}
    ${an.comunhao ? `<div class="card reading"><h3>Antífona da comunhão</h3><p>${esc(an.comunhao)}</p></div>` : ''}
    <p class="note">Textos trazidos do serviço público liturgia-diaria e guardados neste aparelho.</p>`;
  } else if (LEfail[k] === 'erro') {
    corpo = `<div class="card"><p style="margin:0 0 10px">Não consegui buscar as leituras deste dia. Confira a internet e tente de novo.</p><button data-act="leit-de-novo">Tentar de novo</button></div>`;
  } else corpo = '<p class="meta">Buscando as leituras…</p>';
  return `${datebar()}${litCard(info, L)}
  <button data-act="leit-semana">Guardar os próximos 8 dias para usar sem internet</button>${corpo}`;
}
function vAjustes() {
  const p = S.prefs, b = (act, v, t, on) => `<button data-act="${act}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  return `<h1>Ajustes</h1>
  <div class="card field"><label>Aparência</label><div class="chipset">${b('tema', 'light', 'Clara', p.tema === 'light')}${b('tema', 'dark', 'Escura', p.tema === 'dark')}${b('tema', 'auto', 'Igual ao celular', p.tema === 'auto')}</div></div>
  <div class="card field"><label>Ao mudar o tom, escrever</label><div class="chipset">${b('bemol', '0', 'Sustenidos (C#, F#)', !p.bemol)}${b('bemol', '1', 'Bemóis (Db, Gb)', p.bemol)}</div></div>
  <div class="card field"><label>Cópia de segurança</label><p class="note" style="margin:0 0 10px">As músicas ficam só neste aparelho. Guarde uma cópia de vez em quando.</p>
  <div class="row"><button class="grow" data-act="backup">Baixar cópia</button><button class="grow" data-act="backup-copiar">Copiar cópia</button><button class="grow" data-act="restaurar">Restaurar de um arquivo</button></div></div>
  <div class="card"><h3>Sobre o calendário</h3><p class="note" style="margin:6px 0 0">Tempo litúrgico, ano (A, B, C), cor, Glória e Aleluia são calculados no aparelho pelas regras do Missal Romano e do calendário do Brasil, e funcionam sem internet. Com internet, o nome e a cor da celebração vêm junto com as leituras do dia. Memórias de santos e festas próprias da diocese ou do padroeiro não entram no cálculo: em caso de dúvida, vale o Diretório Litúrgico da CNBB.</p></div>`;
}
function render() {
  const r = rota(), info = litInfo(cur);
  document.documentElement.dataset.cor = corDe(LE[dkey(cur)]) || info.cor;
  document.querySelectorAll('nav.tabs a').forEach(a => a.getAttribute('href') === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const v = $('#view'), st = v.scrollTop, same = v.dataset.r === r;
  v.innerHTML = '<div class="wrap">' + ({ hoje: vHoje, musicas: vMusicas, leituras: vLeituras, ajustes: vAjustes }[r])() + '</div>';
  v.dataset.r = r; v.scrollTop = same ? st : 0;
}
function tema() { const t = S.prefs.tema; if (t === 'auto') { if (document.documentElement.dataset.byApp) { delete document.documentElement.dataset.theme; delete document.documentElement.dataset.byApp; } } else { document.documentElement.dataset.theme = t; document.documentElement.dataset.byApp = '1'; } }

/* ---------- avisos e confirmação ---------- */
let toastT;
function toast(m, ms) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms || 3500); }
let mdOk;
function confirmar(tit, txt, sim) { $('#md-tit').textContent = tit; $('#md-txt').textContent = txt; $('#md-sim').textContent = sim || 'Confirmar'; $('#modal').hidden = false; return new Promise(ok => mdOk = ok); }

/* ---------- tocar ---------- */
let T = null, wake = null;
function tocar(id, queue, i) {
  const s = songById(id); if (!s) return;
  pararRolagem();
  T = { s, queue: queue || null, i: i || 0, pos: 0 };
  $('#tocar').hidden = false; desenhaTocar(); $('#tc-body').scrollTop = 0;
  try { if (navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(w => { wake = w; w.addEventListener('release', () => wake = null); }, () => { }); } catch (e) { }
}
function desenhaTocar() {
  const s = T.s, n = s.transp || 0, fl = S.prefs.bemol;
  $('#tc-tit').textContent = s.titulo;
  $('#tc-sub').textContent = T.queue ? `${T.i + 1} de ${T.queue.length} · ${T.queue[T.i].lbl}` : (s.obs || '');
  $('#tc-ant').hidden = $('#tc-prox').hidden = !T.queue;
  if (T.queue) { $('#tc-ant').disabled = T.i === 0; $('#tc-prox').disabled = T.i === T.queue.length - 1; }
  const sh = $('#tc-sheet'); sh.innerHTML = sheetHtml(s.texto, n, fl); sh.style.fontSize = S.prefs.font + 'px';
  const pa = primeiroAcorde(s.texto);
  $('#tc-tom').textContent = (pa ? trTok(pa, n, fl) : '—') + (n ? ` (${n > 0 ? '+' : ''}${n})` : '');
  $('#tc-vel').textContent = s.vel || S.prefs.vel;
}
function pararRolagem() { if (T && T.raf) cancelAnimationFrame(T.raf); if (T) T.raf = null; $('#tc-rolar').textContent = 'Rolar'; }
function rolar() {
  if (T.raf) return pararRolagem();
  const b = $('#tc-body'); let last = performance.now(); T.pos = b.scrollTop; $('#tc-rolar').textContent = 'Parar';
  const step = now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (Math.abs(b.scrollTop - T.pos) > 3) T.pos = b.scrollTop;
    T.pos += (T.s.vel || S.prefs.vel) * dt; b.scrollTop = T.pos;
    if (b.scrollTop + b.clientHeight >= b.scrollHeight - 1) return pararRolagem();
    T.raf = requestAnimationFrame(step);
  };
  T.raf = requestAnimationFrame(step);
}
function fecharTocar() { pararRolagem(); $('#tocar').hidden = true; T = null; try { if (wake) wake.release(); } catch (e) { } render(); }
function filaDoDia() {
  const set = S.sets[dkey(cur)] || {};
  return slots(litInfo(cur)).filter(([k]) => songById(set[k])).map(([k, lbl]) => ({ id: set[k], lbl, k }));
}

/* ---------- editor ---------- */
let ED = null;
function chipsEd() {
  $('#ed-momentos').innerHTML = MOMENTOS.map(([k, t]) => `<button type="button" data-act="ed-mom" data-v="${k}" aria-pressed="${ED.m.has(k)}">${esc(t)}</button>`).join('');
  $('#ed-tempos').innerHTML = TEMPO_KEYS.map(k => `<button type="button" data-act="ed-tempo" data-v="${k}" aria-pressed="${ED.t.has(k)}">${esc(TEMPOS[k])}</button>`).join('');
}
function editar(s) {
  ED = { id: s ? s.id : null, m: new Set(s ? s.momentos : []), t: new Set(s ? s.tempos : []) };
  $('#ed-head').textContent = s ? 'Editar música' : 'Nova música';
  $('#ed-titulo').value = s ? s.titulo : ''; $('#ed-obs').value = s ? (s.obs || '') : ''; $('#ed-texto').value = s ? s.texto : '';
  $('#ed-excluir').hidden = !s; chipsEd(); $('#editor').hidden = false;
}
async function salvarMusica() {
  const titulo = $('#ed-titulo').value.trim();
  if (!titulo) { toast('Escreva o título da música.'); $('#ed-titulo').focus(); return; }
  let s = ED.id && songById(ED.id);
  if (!s) { s = { id: uid(), transp: 0 }; S.songs.push(s); }
  Object.assign(s, { titulo, obs: $('#ed-obs').value.trim(), texto: $('#ed-texto').value.replace(/\r/g, ''), momentos: [...ED.m], tempos: [...ED.t] });
  delete s.exemplo;
  await save(); $('#editor').hidden = true; ED = null;
  if (T && T.s === s) desenhaTocar(); else render();
  toast('Música salva.');
}

/* ---------- escolher música para o roteiro ---------- */
let PK = null;
function abrirPicker(k) {
  const info = litInfo(cur), lbl = slots(info).find(x => x[0] === k)[1];
  PK = { k, season: info.season };
  $('#pk-head').textContent = lbl; $('#pk-sub').textContent = info.tempo; $('#pk-busca').value = '';
  desenhaPicker(); $('#picker').hidden = false;
}
function desenhaPicker() {
  const nq = $('#pk-busca').value.trim().toLowerCase(), set = S.sets[dkey(cur)] || {};
  const all = S.songs.filter(s => !nq || s.titulo.toLowerCase().includes(nq)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt'));
  const sug = all.filter(s => s.momentos.includes(PK.k) && (!s.tempos.length || s.tempos.includes(PK.season)));
  const rest = all.filter(s => !sug.includes(s));
  const li = s => `<li><button class="song" data-act="pk-escolher" data-id="${s.id}"><b>${esc(s.titulo)}</b>
    <span class="pills">${s.momentos.map(m => `<span class="pill">${esc(MOM[m])}</span>`).join('')}${s.tempos.map(t => `<span class="pill on">${esc(TEMPOS[t])}</span>`).join('')}</span></button></li>`;
  $('#pk-lista').innerHTML = `<div class="wrap">${set[PK.k] ? '<button class="danger" data-act="pk-tirar">Tirar a música deste momento</button>' : ''}
    <h3>Indicadas para ${esc($('#pk-head').textContent)} no ${esc(TEMPOS[PK.season])}</h3>
    ${sug.length ? '<ul class="list">' + sug.map(li).join('') + '</ul>' : '<p class="meta" style="margin:0">Nenhuma música marcada para este momento e tempo. Marque na tela de edição da música.</p>'}
    ${rest.length ? '<h3>Todas as outras</h3><ul class="list">' + rest.map(li).join('') + '</ul>' : ''}</div>`;
}

/* ---------- importar arquivos ---------- */
const scripts = {};
const loadScript = src => scripts[src] || (scripts[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; no(new Error('não consegui carregar o leitor deste formato')); }; document.head.appendChild(s); }));
const mediana = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
async function lerPdf(f) {
  await loadScript('vendor/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: f }).promise, out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || 10 }));
    if (!its.length) continue;
    const cw = mediana(its.filter(i => i.s.length > 1 && i.w > 0).map(i => i.w / i.s.length)) || 6, minX = Math.min(...its.map(i => i.x));
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = []; let curL = null;
    for (const i of its) { if (curL && Math.abs(curL.y - i.y) < Math.max(2, i.h * 0.4)) curL.it.push(i); else lines.push(curL = { y: i.y, it: [i] }); }
    const gap = mediana(lines.slice(1).map((l, n) => lines[n].y - l.y)) || 12;
    lines.forEach((l, n) => {
      if (n && lines[n - 1].y - l.y > gap * 1.7) out.push('');
      l.it.sort((a, b) => a.x - b.x); let s = '', end = null;
      for (const i of l.it) {
        const col = Math.round((i.x - minX) / cw);
        if (s.length < col) s += ' '.repeat(col - s.length);
        else if (s && !s.endsWith(' ') && !i.s.startsWith(' ') && end !== null && i.x - end > cw * 0.3) s += ' ';
        s += i.s; end = i.x + i.w;
      }
      out.push(s.replace(/\s+$/, ''));
    });
    out.push('');
  }
  return out.join('\n');
}
async function lerDocx(f) {
  await loadScript('vendor/mammoth.browser.min.js');
  const r = await mammoth.extractRawText({ arrayBuffer: f });
  return r.value.replace(/\n\n/g, '\n');
}
async function importar(files) {
  let n = 0, ult = null; const erros = [];
  toast('Lendo os arquivos…', 20000);
  for (const f of files) {
    try {
      const ext = f.name.split('.').pop().toLowerCase(); let txt;
      const buf = await f.arrayBuffer();
      if (!buf.byteLength) throw new Error('o arquivo chegou vazio. Baixe ele para o aparelho (pasta Downloads) e escolha de lá');
      if (ext === 'pdf') txt = await lerPdf(buf);
      else if (ext === 'docx') txt = await lerDocx(buf);
      else if (ext === 'doc') throw new Error('formato antigo do Word; salve como .docx ou PDF');
      else txt = new TextDecoder('utf-8').decode(buf);
      txt = txt.replace(/\r/g, '').replace(/\t/g, '    ').replace(/\n{3,}/g, '\n\n').trim();
      if (!txt) throw new Error('sem texto dentro (PDF escaneado como foto?)');
      ult = { id: uid(), titulo: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim(), obs: '', texto: txt, momentos: [], tempos: [], transp: 0 };
      S.songs.push(ult); n++;
    } catch (e) { erros.push(f.name + ': ' + e.message); }
  }
  await save(); fM = n ? '_sem' : fM; render();
  if (n === 1 && !erros.length) { editar(ult); toast('Importada. Confira a cifra e marque o momento da missa.'); }
  else toast((n ? `${n} música(s) importada(s). Abra cada uma para marcar o momento e o tempo. ` : '') + (erros.length ? 'Não deu certo: ' + erros.join('; ') : ''), erros.length ? 9000 : 5000);
}

/* ---------- cópia de segurança ---------- */
const backupTxt = () => JSON.stringify({ app: 'cifras-da-missa', v: 1, songs: S.songs, sets: S.sets, prefs: S.prefs });
async function restaurar(f) {
  try {
    const j = JSON.parse(await f.text()); if (!Array.isArray(j.songs)) throw 0;
    if (!await confirmar('Restaurar a cópia?', `A cópia tem ${j.songs.length} músicas e vai substituir as ${S.songs.length} que estão no aparelho.`, 'Restaurar')) return;
    S.songs = j.songs; S.sets = j.sets || {}; Object.assign(S.prefs, j.prefs || {}); await save(); tema(); render(); toast('Cópia restaurada.');
  } catch (e) { toast('Este arquivo não é uma cópia do Cifras da Missa.'); }
}

/* ---------- ações ---------- */
const mudaDia = d => { cur = d; render(); };
const A = {
  'dia-': () => mudaDia(add(cur, -1)), 'dia+': () => mudaDia(add(cur, 1)), 'dia-hoje': () => mudaDia(hoje()),
  'dia-dom': () => mudaDia(add(cur, dow(cur) === 0 ? 7 : 7 - dow(cur))),
  slot: el => { const k = el.dataset.k, set = S.sets[dkey(cur)] || {}; if (songById(set[k])) { const fq = filaDoDia(), i = fq.findIndex(x => x.k === k); tocar(set[k], fq, i); } else abrirPicker(k); },
  trocar: el => abrirPicker(el.dataset.k),
  'tocar-missa': () => { const fq = filaDoDia(); if (fq.length) tocar(fq[0].id, fq, 0); },
  abrir: el => tocar(el.dataset.id),
  importar: () => { $('#arq').value = ''; $('#arq').click(); }, nova: () => editar(null),
  'f-mom': el => { fM = el.dataset.v; render(); }, 'f-tempo': el => { fT = el.dataset.v; render(); },
  'fechar-tocar': fecharTocar,
  'tc-toque': () => { if (T) rolar(); },
  'tc-ant': () => { if (T.i > 0) tocar(T.queue[T.i - 1].id, T.queue, T.i - 1); },
  'tc-prox': () => { if (T.i < T.queue.length - 1) tocar(T.queue[T.i + 1].id, T.queue, T.i + 1); },
  'tc-editar': () => { pararRolagem(); editar(T.s); },
  'tom-': () => { T.s.transp = ((T.s.transp || 0) - 1 + 18) % 12 - 6; save(); desenhaTocar(); },
  'tom+': () => { T.s.transp = ((T.s.transp || 0) + 1 + 18) % 12 - 6; save(); desenhaTocar(); },
  'fonte-': () => { S.prefs.font = Math.max(11, S.prefs.font - 1); save(); desenhaTocar(); },
  'fonte+': () => { S.prefs.font = Math.min(40, S.prefs.font + 1); save(); desenhaTocar(); },
  'vel-': () => { T.s.vel = Math.max(5, (T.s.vel || S.prefs.vel) - 5); save(); desenhaTocar(); },
  'vel+': () => { T.s.vel = Math.min(200, (T.s.vel || S.prefs.vel) + 5); save(); desenhaTocar(); },
  rolar: () => rolar(),
  'fechar-editor': () => { $('#editor').hidden = true; ED = null; },
  'salvar-musica': salvarMusica,
  'ed-mom': el => { ED.m.has(el.dataset.v) ? ED.m.delete(el.dataset.v) : ED.m.add(el.dataset.v); chipsEd(); },
  'ed-tempo': el => { ED.t.has(el.dataset.v) ? ED.t.delete(el.dataset.v) : ED.t.add(el.dataset.v); chipsEd(); },
  'excluir-musica': async () => {
    const s = songById(ED.id); if (!s) return;
    if (!await confirmar('Excluir a música?', `"${s.titulo}" sai do repertório e dos roteiros.`, 'Excluir')) return;
    S.songs = S.songs.filter(x => x !== s);
    for (const k in S.sets) for (const m in S.sets[k]) if (S.sets[k][m] === s.id) delete S.sets[k][m];
    await save(); $('#editor').hidden = true; ED = null;
    if (T) { pararRolagem(); $('#tocar').hidden = true; T = null; } render(); toast('Música excluída.');
  },
  'fechar-picker': () => { $('#picker').hidden = true; PK = null; },
  'pk-escolher': el => { const k = dkey(cur); (S.sets[k] = S.sets[k] || {})[PK.k] = el.dataset.id; save(); $('#picker').hidden = true; PK = null; render(); },
  'pk-tirar': () => { const k = dkey(cur); if (S.sets[k]) delete S.sets[k][PK.k]; save(); $('#picker').hidden = true; PK = null; render(); },
  'md-sim': () => { $('#modal').hidden = true; mdOk && mdOk(true); }, 'md-nao': () => { $('#modal').hidden = true; mdOk && mdOk(false); },
  'leit-de-novo': () => { delete LEfail[dkey(cur)]; render(); },
  'leit-semana': async () => {
    let ok = 0; toast('Buscando as leituras…', 20000);
    for (let i = 0; i < 8; i++) { try { await leit(dkey(add(cur, i))); ok++; } catch (e) { } }
    toast(ok === 8 ? 'Leituras de 8 dias guardadas no aparelho.' : ok ? `Guardei ${ok} de 8 dias. Tente de novo com a internet melhor.` : 'Sem conexão com o serviço de leituras.'); render();
  },
  tema: el => { S.prefs.tema = el.dataset.v; save(); tema(); render(); },
  bemol: el => { S.prefs.bemol = el.dataset.v === '1'; save(); render(); },
  backup: () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backupTxt()], { type: 'application/json' })); a.download = `cifras-da-missa-${dkey(hoje())}.json`; document.body.appendChild(a); a.click(); a.remove(); toast('Cópia gerada. Guarde o arquivo em lugar seguro.'); } catch (e) { toast('Não consegui gerar o arquivo. Use Copiar cópia.'); } },
  'backup-copiar': () => navigator.clipboard.writeText(backupTxt()).then(() => toast('Cópia copiada. Cole num e-mail ou nota para guardar.'), () => toast('Não consegui copiar neste aparelho.')),
  restaurar: () => { $('#arq-backup').value = ''; $('#arq-backup').click(); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const f = A[el.dataset.act]; if (f) { if (el.dataset.act === 'tc-toque' && window.getSelection && String(getSelection())) return; f(el); } });
document.addEventListener('input', e => {
  if (e.target.id === 'mu-busca') { q = e.target.value; $('#mu-lista').innerHTML = listaMusicas(); }
  if (e.target.id === 'pk-busca') desenhaPicker();
});
document.addEventListener('change', e => {
  if (e.target.id === 'dt' && e.target.value) { const [y, m, d] = e.target.value.split('-').map(Number); mudaDia(D(y, m, d)); }
  if (e.target.id === 'arq' && e.target.files.length) importar([...e.target.files]);
  if (e.target.id === 'arq-backup' && e.target.files[0]) restaurar(e.target.files[0]);
});
window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && T && !wake) try { navigator.wakeLock.request('screen').then(w => { wake = w; w.addEventListener('release', () => wake = null); }, () => { }); } catch (e) { } });

/* ---------- exemplos (hinos em latim, domínio público) ---------- */
const EXEMPLOS = [
  { titulo: 'Tantum Ergo', obs: 'Hino latino, São Tomás de Aquino', momentos: ['adoracao', 'comunhao'], tempos: [],
    texto: 'C          G       Am     F\nTantum ergo Sacramentum\nC      F    G\nVeneremur cernui\nC         G       Am     F\nEt antiquum documentum\nC    Dm   G   C\nNovo cedat ritui\nF           C        Dm     G\nPraestet fides supplementum\nC     F    G  C\nSensuum defectui' },
  { titulo: 'Adeste Fideles', obs: 'Hino latino de Natal', momentos: ['entrada'], tempos: ['natal'],
    texto: 'G           D     G     D\nAdeste fideles, laeti triumphantes\nEm   A7  D      G   D  A7  D\nVenite, venite in Bethlehem\nG       D7    G    C   G   D\nNatum videte Regem angelorum\n\nG\nVenite adoremus\nG\nVenite adoremus\nC       G     D7    G   D7  G\nVenite adoremus    Dominum' },
];

(async function init() {
  await store.open();
  const st = await store.get('state');
  if (st && Array.isArray(st.songs)) { S = st; S.prefs = Object.assign({ font: 20, vel: 30, tema: 'light', bemol: false }, st.prefs); if (S.prefs.v !== 2) { S.prefs.tema = 'light'; S.prefs.font = Math.max(20, S.prefs.font); S.prefs.v = 2; } S.sets = S.sets || {}; }
  else { S.songs = EXEMPLOS.map(e => Object.assign({ id: uid(), transp: 0, exemplo: true }, e)); await save(); }
  tema(); render();
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
})();
