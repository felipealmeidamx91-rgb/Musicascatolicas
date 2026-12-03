/* Calendário litúrgico (rito romano, calendário do Brasil). Datas em UTC. */
const DAY = 864e5;
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const add = (dt, n) => new Date(dt.getTime() + n * DAY);
const dow = dt => dt.getUTCDay();
const dkey = dt => dt.toISOString().slice(0, 10);
const dif = (a, b) => Math.round((a - b) / DAY);
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const TEMPOS = { advento: 'Advento', natal: 'Natal', quaresma: 'Quaresma', pascoa: 'Páscoa', comum: 'Tempo Comum' };

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
    f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return D(y, mo, da);
}
const sunOnAfter = d => add(d, (7 - dow(d)) % 7);
function advent1(y) { const x = D(y, 12, 24); return add(x, -dow(x) - 21); }
function epiphany(y) { return sunOnAfter(D(y, 1, 2)); }
function baptism(y) { const e = epiphany(y); return e.getUTCDate() >= 7 ? add(e, 1) : add(e, 7); }
function holyFamily(cy) { const c = D(cy, 12, 25); return dow(c) === 0 ? D(cy, 12, 30) : sunOnAfter(add(c, 1)); }

function baseInfo(dt) {
  const y = dt.getUTCFullYear(), E = easter(y), t = dt.getTime(), w = dow(dt), s = add(dt, -w), dn = DIAS[w];
  const adv = advent1(y), bap = baptism(y), ash = add(E, -46), pent = add(E, 49), xmas = D(y, 12, 25);
  const r = { season: 'comum', cor: 'verde', rank: w === 0 ? 'dom' : 'feria', gloria: w === 0, aleluia: true, nome: '', seq: null, semMissa: false };
  const is = d => d.getTime() === t;
  const natal = cy => {
    r.season = 'natal'; r.cor = 'branco';
    const m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    if (m === 12 && d === 25) { r.nome = 'Natal do Senhor'; r.rank = 'sol'; }
    else if (is(holyFamily(cy))) { r.nome = 'Sagrada Família de Jesus, Maria e José'; r.rank = 'festa'; }
    else if (m === 1 && d === 1) { r.nome = 'Santa Maria, Mãe de Deus'; r.rank = 'sol'; }
    else if (is(epiphany(cy + 1))) { r.nome = 'Epifania do Senhor'; r.rank = 'sol'; }
    else if (is(baptism(cy + 1))) { r.nome = 'Batismo do Senhor'; r.rank = 'festa'; }
    else if (m === 12 && d === 26) { r.nome = 'Santo Estêvão, primeiro mártir'; r.cor = 'vermelho'; r.rank = 'festa'; }
    else if (m === 12 && d === 27) { r.nome = 'São João, apóstolo e evangelista'; r.rank = 'festa'; }
    else if (m === 12 && d === 28) { r.nome = 'Santos Inocentes, mártires'; r.cor = 'vermelho'; r.rank = 'festa'; }
    else if (m === 12) { r.nome = dn + ' na Oitava do Natal'; r.gloria = true; }
    else { r.nome = dn + ' do Tempo do Natal'; }
  };
  if (t >= adv.getTime()) {
    if (t < xmas.getTime()) {
      const n = 1 + dif(s, adv) / 7;
      r.season = 'advento'; r.gloria = false; r.cor = (w === 0 && n === 3) ? 'rosa' : 'roxo';
      r.nome = w === 0 ? `${n}º Domingo do Advento` : `${dn} da ${n}ª semana do Advento`;
    } else natal(y);
  } else if (t <= bap.getTime()) natal(y - 1);
  else if (t < ash.getTime()) {
    const w1 = add(bap, -dow(bap)), n = 1 + dif(s, w1) / 7;
    r.nome = w === 0 ? `${n}º Domingo do Tempo Comum` : `${dn} da ${n}ª semana do Tempo Comum`;
  } else if (t < E.getTime()) {
    const k = dif(E, dt);
    r.season = 'quaresma'; r.cor = 'roxo'; r.gloria = false; r.aleluia = false;
    if (k === 46) r.nome = 'Quarta-feira de Cinzas';
    else if (k > 42) r.nome = dn + ' depois das Cinzas';
    else if (k === 7) { r.nome = 'Domingo de Ramos e da Paixão do Senhor'; r.cor = 'vermelho'; r.rank = 'sol'; }
    else if (k > 3 && k < 7) r.nome = dn + ' da Semana Santa';
    else if (k === 3) { r.nome = 'Quinta-feira Santa, Ceia do Senhor'; r.cor = 'branco'; r.gloria = true; r.rank = 'sol'; }
    else if (k === 2) { r.nome = 'Sexta-feira da Paixão do Senhor'; r.cor = 'vermelho'; r.semMissa = true; r.rank = 'sol'; }
    else if (k === 1) { r.nome = 'Sábado Santo, Vigília Pascal'; r.cor = 'branco'; r.gloria = true; r.aleluia = true; r.season = 'pascoa'; r.rank = 'sol'; }
    else {
      const n = 1 + dif(s, add(E, -42)) / 7;
      if (w === 0 && n === 4) r.cor = 'rosa';
      r.nome = w === 0 ? `${n}º Domingo da Quaresma` : `${dn} da ${n}ª semana da Quaresma`;
    }
  } else if (t <= pent.getTime()) {
    const k = dif(dt, E), n = 1 + dif(s, E) / 7;
    r.season = 'pascoa'; r.cor = 'branco';
    if (k === 0) { r.nome = 'Domingo de Páscoa, Ressurreição do Senhor'; r.rank = 'sol'; r.seq = 'obrigatória'; }
    else if (k < 7) { r.nome = dn + ' na Oitava da Páscoa'; r.gloria = true; }
    else if (k === 49) { r.nome = 'Domingo de Pentecostes'; r.cor = 'vermelho'; r.rank = 'sol'; r.seq = 'obrigatória'; }
    else if (w === 0) {
      r.nome = n === 2 ? '2º Domingo da Páscoa, da Divina Misericórdia' : n === 7 ? 'Ascensão do Senhor' : `${n}º Domingo da Páscoa`;
      if (n === 7) r.rank = 'sol';
    } else r.nome = `${dn} da ${n}ª semana da Páscoa`;
  } else {
    const k = dif(dt, E), n = 35 - dif(adv, s) / 7;
    if (k === 56) { r.nome = 'Santíssima Trindade'; r.cor = 'branco'; r.rank = 'sol'; }
    else if (k === 60) { r.nome = 'Santíssimo Corpo e Sangue de Cristo (Corpus Christi)'; r.cor = 'branco'; r.rank = 'sol'; r.seq = 'facultativa'; }
    else if (k === 68) { r.nome = 'Sagrado Coração de Jesus'; r.cor = 'branco'; r.rank = 'sol'; }
    else if (w === 0 && n === 34) { r.nome = 'Nosso Senhor Jesus Cristo, Rei do Universo'; r.cor = 'branco'; r.rank = 'sol'; }
    else r.nome = w === 0 ? `${n}º Domingo do Tempo Comum` : `${dn} da ${n}ª semana do Tempo Comum`;
  }
  if (r.rank === 'sol' || r.rank === 'festa') r.gloria = !r.semMissa && r.nome.indexOf('Ramos') < 0;
  return r;
}

const _fixCache = {};
function fixedMap(y) {
  if (_fixCache[y]) return _fixCache[y];
  const m = {}, E = easter(y);
  let ts = sunOnAfter(D(y, 11, 1)); if (ts.getUTCDate() === 2) ts = D(y, 11, 1);
  const list = [
    [D(y, 2, 2), 'Apresentação do Senhor', 'branco', 'fs'],
    [D(y, 3, 19), 'São José, esposo de Maria', 'branco', 'sol'],
    [D(y, 3, 25), 'Anunciação do Senhor', 'branco', 'sol'],
    [D(y, 6, 24), 'Natividade de São João Batista', 'branco', 'sol'],
    [sunOnAfter(D(y, 6, 28)), 'São Pedro e São Paulo, apóstolos', 'vermelho', 'sol'],
    [D(y, 8, 6), 'Transfiguração do Senhor', 'branco', 'fs'],
    [sunOnAfter(D(y, 8, 15)), 'Assunção de Nossa Senhora', 'branco', 'sol'],
    [D(y, 9, 14), 'Exaltação da Santa Cruz', 'vermelho', 'fs'],
    [D(y, 10, 12), 'Nossa Senhora Aparecida, padroeira do Brasil', 'branco', 'sol'],
    [ts, 'Todos os Santos', 'branco', 'sol'],
    [D(y, 11, 2), 'Comemoração de todos os fiéis defuntos', 'roxo', 'fin'],
    [D(y, 11, 9), 'Dedicação da Basílica do Latrão', 'branco', 'fs'],
    [D(y, 12, 8), 'Imaculada Conceição de Nossa Senhora', 'branco', 'sol'],
    [D(y, 12, 12), 'Nossa Senhora de Guadalupe', 'branco', 'festa'],
  ];
  for (let [d, nome, cor, rank] of list) {
    const b = baseInfo(d), k = dif(d, E), sun = dow(d) === 0;
    if (rank === 'sol') {
      if (k >= -7 && k <= 7) d = add(E, 8);
      else if (sun && b.season !== 'comum') d = add(d, 1);
    } else if (rank === 'fs') { if (b.season !== 'comum' && sun) continue; }
    else if (rank === 'festa') { if (sun) continue; }
    if (baseInfo(d).rank === 'sol' && rank !== 'sol') continue;
    m[dkey(d)] = { nome, cor, rank };
  }
  return (_fixCache[y] = m);
}

function litInfo(dt) {
  const r = baseInfo(dt), y = dt.getUTCFullYear(), f = fixedMap(y)[dkey(dt)];
  if (f) {
    r.nome = f.nome; r.cor = f.cor;
    if (f.rank === 'fin') { r.gloria = false; r.rank = 'sol'; }
    else { r.gloria = true; r.rank = f.rank === 'festa' ? 'festa' : f.rank === 'fs' ? 'festa' : 'sol'; }
  }
  const ly = y + (dt.getTime() >= advent1(y).getTime() ? 1 : 0);
  r.anoDom = 'CAB'[ly % 3];
  r.anoFeria = ly % 2 ? 'I (ímpar)' : 'II (par)';
  r.domingo = dow(dt) === 0;
  r.tempo = TEMPOS[r.season];
  return r;
}

if (typeof module !== 'undefined') module.exports = { D, add, dkey, litInfo, easter, advent1, baptism };
