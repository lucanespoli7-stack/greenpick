// Motore di analisi GreenPick: forma casa/trasferta, rating corretti per gli
// avversari, modello di Poisson, Elo, segnali con quota e schede partita.
// Legge LEAGUE_DATA (js/data.js) e TEAM_COLORS / TEAM_KITS (js/squadre.js).
// Tutti i testi passano da tr(it, en) per la versione inglese.

const tr = (it, en) => (getLang() === 'en' ? en : it);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
const f1 = n => { const s = n.toFixed(1); return getLang() === 'en' ? s : s.replace('.', ','); };
const fq = n => { const s = n.toFixed(2); return getLang() === 'en' ? s : s.replace('.', ','); };
const pc = x => Math.round(x * 100);
const ord = n => formatOrdinal(n);
const labR = r => ({ W: tr('V', 'W'), D: tr('N', 'D'), L: tr('P', 'L') }[r]);
const ck = d => { const [dd, mm] = d.split('.').map(Number); return (mm < 7 ? mm + 12 : mm) * 100 + dd; };

let LGK = null, LGCUR = null, M = [], FX = [], CHS = [];
let RAT = null, ELO = {}, FASCIA = {}, RK = { h: {}, a: {}, t: {}, n: 0 };
const MD = [];

function isLeagueActive(k) {
  const l = LEAGUES.find(x => x.id === k);
  return !!(l && l.attivo);
}

function matchId(k, h, a) { return `${k}--${slug(h + '-' + a)}`; }

function setLeague(k) {
  LGK = k; LGCUR = LEAGUE_DATA[k]; M = LGCUR.M; FX = LGCUR.FX; CHS = LGCUR.CH || [];
  RAT = null; MD.length = 0;
  ranks(); calcElo(); calcRatings();
}

// ---------- Forma ----------
function form(team, home, all, lim) {
  const g = M.map((x, i) => [x, i])
    .filter(([x]) => all ? (x[2] === team || x[3] === team) : home ? x[2] === team : x[3] === team)
    .slice(0, lim || (all ? 99 : 5))
    .map(([x, i]) => {
      const hm = all ? x[2] === team : home;
      const f = hm ? x[4] : x[5], a = hm ? x[5] : x[4];
      return { i, gw: x[0], d: x[1], op: hm ? x[3] : x[2], hm, f, a, r: f > a ? 'W' : f < a ? 'L' : 'D' };
    });
  const s = { n: g.length, pts: 0, gf: 0, ga: 0, w: 0, dr: 0, l: 0, cs: 0, ov: 0, sc: 0 };
  g.forEach(x => {
    s.pts += x.r === 'W' ? 3 : x.r === 'D' ? 1 : 0; s.gf += x.f; s.ga += x.a;
    s[x.r === 'W' ? 'w' : x.r === 'D' ? 'dr' : 'l']++;
    if (!x.a) s.cs++; if (x.f) s.sc++; if (x.f + x.a > 2.5) s.ov++;
  });
  s.ppg = s.n ? s.pts / s.n : 0;
  return { g, s };
}
const pct = s => Math.round(s.ppg / 3 * 100);
const pg = (s, v) => (s.n ? v / s.n : 0);

// Posizioni in classifica per punti/gol (casa, trasferta, totale)
const MET = [
  ['pts', s => pg(s, s.pts)], ['gf', s => pg(s, s.gf)], ['ga', s => -pg(s, s.ga)],
  ['ov', s => pg(s, s.ov)], ['cs', s => pg(s, s.cs)], ['sc', s => pg(s, s.sc)]
];
function ranks() {
  const teams = [...new Set(M.flatMap(x => [x[2], x[3]]))];
  RK = { h: {}, a: {}, t: {}, n: teams.length };
  for (const side of ['h', 'a', 't']) {
    const S = teams.map(t => [t, side === 't' ? form(t, false, true).s : form(t, side === 'h').s]);
    for (const [t] of S) RK[side][t] = {};
    for (const [id, rv] of MET) {
      const vals = S.map(([t, s]) => [t, rv(s) + (id === 'pts' ? (s.gf - s.ga) / 1000 + s.gf / 1e6 : 0)]);
      for (const [t, v] of vals) RK[side][t][id] = 1 + vals.filter(([, w]) => w > v + 1e-9).length;
    }
  }
}

// ---------- Cambi di allenatore ----------
function cut(F, c) {
  if (!F.g.length) return -1;
  const k = ck(c.d); const j = F.g.findIndex(x => ck(x.d) < k);
  return j < 0 ? -1 : j;
}
function crow(c) {
  return `<tr class="ch"><td colspan="5">↑ ${esc(c.to)} (${tr('dal', 'from')} ${esc(c.d)}) &nbsp;·&nbsp; ↓ ${esc(c.from)}</td></tr>`;
}
function coachSub(c, F) {
  if (!c) return '';
  const j = cut(F, c);
  if (j === 0) return `<div class="coach">↑ ${tr('Nuovo allenatore', 'New coach')} ${esc(c.to)} ${tr('dal', 'since')} ${esc(c.d)}: ${tr('queste gare sono tutte con', 'all these matches were under')} ${esc(c.from)}</div>`;
  if (j < 0) return `<div class="coach">${tr('Allenatore', 'Coach')} ${esc(c.to)} ${tr('dal', 'since')} ${esc(c.d)} (${tr('prima', 'before')} ${esc(c.from)}): ${tr('gare tutte con lui', 'all matches under him')}</div>`;
  return `<div class="coach">↑ ${tr('Cambio allenatore il', 'Coaching change on')} ${esc(c.d)}: ${esc(c.from)} → ${esc(c.to)}</div>`;
}
// Nuovo allenatore con meno di 5 partite: dati meno affidabili
function newCoach(team) {
  const c = CHS.find(z => z.t === team); if (!c) return null;
  const n = M.filter(x => (x[2] === team || x[3] === team) && ck(x[1]) > ck(c.d)).length;
  return n < 5 ? { c, n } : null;
}

// ---------- Colori e magliette ----------
const tcol = n => (TEAM_COLORS[n] || ['var(--ink)'])[0];
function flag(n) {
  const k = TEAM_KITS[n] || ['v', (TEAM_COLORS[n] || [0, ['#888', '#ccc']])[1]];
  const [t, c, sl, co] = k, id = 'js-' + slug(n) + '-' + (flag.k = (flag.k || 0) + 1);
  const r = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  let b = '';
  if (t === 'v') { for (let q = 0; q < 10; q++) b += r(q * 4.4 - 2, 0, 4.5, 40, c[q % 2 ? 0 : 1]); }
  else if (t === 'h') b = r(0, 0, 20, 40, c[0]) + r(20, 0, 20, 40, c[1]);
  else if (t === 'd') b = r(0, 0, 40, 40, c[1]) + `<path d="M0 0H40L0 40Z" fill="${c[0]}"/>`;
  else if (t === 'x') b = r(0, 0, 40, 40, c[0]) + `<path d="M8 4L14 2L36 34L30 40Z" fill="${c[1]}"/>`;
  else if (t === 'c') b = r(0, 0, 40, 40, c[0]) + r(17.6, 4, 4.8, 36, c[1]) + r(0, 15, 40, 4.8, c[1]);
  else if (t === 'p') b = r(0, 0, 40, 40, c[0]) + r(14.5, 0, 11, 40, c[2]) + r(16, 0, 8, 40, c[1]);
  else if (t === 'b') { b = r(0, 0, 40, 40, c[0]); const hh = c.length - 1 > 2 ? 2.2 : 5; c.slice(1).forEach((x, q) => b += r(0, 15 + q * hh, 40, hh + .1, x)); }
  else b = r(0, 0, 40, 40, c[0]);
  const P = 'M13 3L6 6L1 13L6 17L9 14V37H31V14L34 17L39 13L34 6L27 3C26 6 23 8 20 8C17 8 14 6 13 3Z';
  const sv = sl ? `<path d="M13 3L6 6L1 13L6 17L9 14L9.5 5Z" fill="${sl}"/><path d="M27 3L34 6L39 13L34 17L31 14L30.5 5Z" fill="${sl}"/>` : '';
  return `<svg class="flag" viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="${id}"><path d="${P}"/></clipPath></defs><g clip-path="url(#${id})">${b}${sv}</g><path d="M13.2 3.2C14.2 6.2 17 8.2 20 8.2C23 8.2 25.8 6.2 26.8 3.2" fill="none" stroke="${co || 'rgba(0,0,0,.35)'}" stroke-width="${co ? 2 : 1}"/><path d="${P}" fill="none" stroke="rgba(0,0,0,.35)" stroke-linejoin="round"/></svg>`;
}

// ---------- Rating e modello ----------
const DERBY = [['Milan', 'Inter'], ['Roma', 'Lazio'], ['Torino', 'Juventus'], ['Genoa', 'Sampdoria'], ['Inter', 'Juventus'], ['Milan', 'Juventus'], ['Napoli', 'Roma'], ['Fiorentina', 'Juventus']];
const isDerby = (h, a) => !!(LGCUR && LGCUR.DER) && DERBY.some(([x, y]) => (x === h && y === a) || (x === a && y === h));

// Rating attacco/difesa corretti per la forza degli avversari; base della stagione precedente come prior
function calcRatings() {
  const PRIOR = 8, PR = (LGCUR && LGCUR.PRI) || {};
  const G = M.map(x => [x[2], x[3], x[4], x[5]]);
  const HA = G.reduce((s, x) => s + x[2], 0) / G.length, AA = G.reduce((s, x) => s + x[3], 0) / G.length;
  const T = [...new Set(G.flatMap(x => [x[0], x[1]]))], att = {}, def = {};
  T.forEach(n => { att[n] = 1; def[n] = 1; });
  for (let it = 0; it < 30; it++) {
    const na = {}, nd = {};
    for (const n of T) {
      const p = PR[n] || [0.85, 1.15];
      let sc = PRIOR * p[0], ex = PRIOR, co = PRIOR * p[1], ec = PRIOR;
      for (const [h, a, hg, ag] of G) {
        if (h === n) { sc += hg / HA; ex += def[a]; co += ag / AA; ec += att[a]; }
        else if (a === n) { sc += ag / AA; ex += def[h]; co += hg / HA; ec += att[h]; }
      }
      na[n] = sc / ex; nd[n] = co / ec;
    }
    const ma = T.reduce((s, n) => s + na[n], 0) / T.length, mdf = T.reduce((s, n) => s + nd[n], 0) / T.length;
    T.forEach(n => { att[n] = na[n] / ma; def[n] = nd[n] / mdf; });
  }
  RAT = { att, def, HA, AA };
}
function pOver(lh, la) { const l = lh + la; return 1 - Math.exp(-l) * (1 + l + l * l / 2); }
function overRes(team) {
  const { att, def, HA, AA } = RAT; let act = 0, exp = 0, n = 0;
  for (const x of M) {
    if (x[2] !== team && x[3] !== team) continue;
    n++; act += x[4] + x[5] > 2 ? 1 : 0;
    exp += pOver(HA * att[x[2]] * def[x[3]], AA * att[x[3]] * def[x[2]]);
  }
  return n ? (act - exp) / n : 0;
}
function model(h, a) {
  if (!RAT) calcRatings();
  const { HA, AA } = RAT;
  const sh_ = n => { const nc = newCoach(n); return nc ? 1 - 0.3 * (5 - nc.n) / 5 : 1; };
  const att = {}, def = {};
  for (const n of [h, a]) { const s = sh_(n); att[n] = 1 + (RAT.att[n] - 1) * s; def[n] = 1 + (RAT.def[n] - 1) * s; }
  const st = (tm, home) => { const g = M.filter(x => (home ? x[2] : x[3]) === tm); let f = 0, c = 0; g.forEach(x => { f += home ? x[4] : x[5]; c += home ? x[5] : x[4]; }); return [f / g.length, c / g.length]; };
  const [hf, hc] = st(h, true), [af, ac] = st(a, false);
  // Forma recente adattiva: le ultime 5 casa/trasferta pesano fino al 30% quando si discostano dalla stagione
  const l5 = (tm, home) => { const g = M.filter(x => (home ? x[2] : x[3]) === tm).slice(0, 5); if (g.length < 3) return null; let f = 0, c = 0; g.forEach(x => { f += home ? x[4] : x[5]; c += home ? x[5] : x[4]; }); return [f / g.length, c / g.length]; };
  const r5h = l5(h, true), r5a = l5(a, false), wf = (r, s) => Math.min(.3, .3 * Math.abs(r - s) / Math.max(.5, s));
  let lh = HA * att[h] * def[a], la = AA * att[a] * def[h];
  if (r5h && r5a) {
    const wh = Math.max(wf(r5h[0], hf), wf(r5a[1], ac)), wa = Math.max(wf(r5a[0], af), wf(r5h[1], hc));
    lh = (1 - wh) * lh + wh * (r5h[0] * r5a[1] / HA); la = (1 - wa) * la + wa * (r5a[0] * r5h[1] / AA);
  }
  // Tendenza over oltre le attese: effetto massimo ±8% sui gol attesi
  const k = Math.max(-0.08, Math.min(0.08, (overRes(h) + overRes(a)) / 2 * 0.4));
  let lh2 = lh * (1 + k), la2 = la * (1 + k);
  // Derby di Serie A: meno gol e più pareggi
  if (isDerby(h, a)) { const mm = (lh2 + la2) / 2, dd = (lh2 - la2) / 2; lh2 = .85 * (mm + .7 * dd); la2 = .85 * (mm - .7 * dd); }
  const P = (l, k) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return Math.exp(-l) * l ** k / f; };
  let p1 = 0, px = 0, p2 = 0, o = 0, best = [0, 0, 0];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const p = P(lh2, i) * P(la2, j);
    if (i > j) p1 += p; else if (i < j) p2 += p; else px += p;
    if (i + j > 2) o += p; if (p > best[0]) best = [p, i, j];
  }
  const sh = 1 - Math.exp(-lh2), sa = 1 - Math.exp(-la2);
  return { lh: lh2, la: la2, p1, px, p2, o, best, sh, sa, gg: sh * sa };
}

// ---------- Elo e fasce ----------
const FN = () => [tr('alta', 'top'), tr('medio-alta', 'upper-middle'), tr('medio-bassa', 'lower-middle'), tr('bassa', 'bottom')];
function calcElo() {
  ELO = {}; const R = n => ELO[n] ?? (ELO[n] = 1500);
  const order = M.map((x, i) => [x, i]).sort((p, q) => ck(p[0][1]) - ck(q[0][1]) || q[1] - p[1]);
  for (const [x] of order) {
    const h = x[2], a = x[3], eh = 1 / (1 + 10 ** ((R(a) - R(h) - 60) / 400));
    const s = x[4] > x[5] ? 1 : x[4] < x[5] ? 0 : .5, k = 30 * Math.sqrt(1 + Math.abs(x[4] - x[5]));
    ELO[h] += k * (s - eh); ELO[a] -= k * (s - eh);
  }
  const rk = Object.keys(ELO).sort((p, q) => ELO[q] - ELO[p]), q = Math.ceil(rk.length / 4);
  FASCIA = {}; rk.forEach((n, i) => FASCIA[n] = Math.min(3, Math.floor(i / q)));
}
function vsSimili(team, opp) {
  const f = FASCIA[opp];
  const g = M.map((x, i) => [x, i]).filter(([x]) => (x[2] === team && FASCIA[x[3]] === f) || (x[3] === team && FASCIA[x[2]] === f))
    .map(([x, i]) => { const hm = x[2] === team, gf = hm ? x[4] : x[5], ga = hm ? x[5] : x[4]; return { i, gf, ga, r: gf > ga ? 'W' : gf < ga ? 'L' : 'D' }; });
  const n = g.length, s = k => g.reduce((a, x) => a + x[k], 0);
  return { f, g, n, w: g.filter(x => x.r === 'W').length, d: g.filter(x => x.r === 'D').length, l: g.filter(x => x.r === 'L').length, gf: n ? s('gf') / n : 0, ga: n ? s('ga') / n : 0, ov: n ? Math.round(g.filter(x => x.gf + x.ga > 2).length / n * 100) : 0 };
}
function simBlock(team, opp, side) {
  const v = vsSimili(team, opp), T = form(team, false, true).s, few = v.n < 3, fn = FN();
  const cmp = (x, y, inv) => { const d = x - y; if (Math.abs(d) < 0.3) return ''; return (inv ? d < 0 : d > 0) ? ' up' : ' dn'; };
  const qq = Math.ceil(RK.n / 4), lo = v.f * qq + 1, hi = Math.min(RK.n, (v.f + 1) * qq);
  return `<div class="sim ${side}${few ? ' few' : ''}"><div class="st"><b>${esc(team)}</b> ${tr('contro fascia', 'vs')} ${fn[v.f]}${tr('', ' tier')} <span>(${tr('come', 'like')} ${esc(opp)})</span></div>
   <div class="fx">${tr(`Fascia ${fn[v.f]} = squadre dalla ${lo}ª alla ${hi}ª posizione per forza`, `${fn[v.f][0].toUpperCase() + fn[v.f].slice(1)} tier = teams ranked ${ord(lo)} to ${ord(hi)} by strength`)}</div>
   ${v.n ? `<div class="form">${v.g.map(x => `<span class="chip ${x.r}" tabindex="0" data-i="${x.i}">${labR(x.r)}</span>`).join('')}</div>
   <div class="sl">${v.w}${labR('W')} ${v.d}${labR('D')} ${v.l}${labR('L')} ${tr('in', 'in')} ${v.n} ${v.n === 1 ? tr('gara', 'match') : tr('gare', 'matches')}${few ? tr(' · indicativo', ' · indicative') : ''}</div>
   <div class="sl m mo mg">${tr('Gol fatti', 'Scored')} <b class="${cmp(v.gf, pg(T, T.gf))}">${f1(v.gf)}</b> <span>(${tr('media', 'avg')} ${f1(pg(T, T.gf))})</span> · ${tr('subiti', 'conceded')} <b class="${cmp(v.ga, pg(T, T.ga), 1)}">${f1(v.ga)}</b> <span>(${f1(pg(T, T.ga))})</span> · over ${v.ov}%</div>`
    : `<div class="sl">${tr('Nessuna partita contro questa fascia', 'No matches against this tier')}</div>`}</div>`;
}

// Over "pesato": conta di più contro avversari di forza simile, metà peso con 3+ gol di scarto
function overW(team, mode, lim) {
  if (!RAT) calcRatings(); const { att, def, HA, AA } = RAT;
  const g = M.filter(x => mode === 'h' ? x[2] === team : mode === 'a' ? x[3] === team : (x[2] === team || x[3] === team)).slice(0, lim || 99);
  let sw = 0, so = 0, act = 0, exp = 0;
  for (const x of g) {
    const hm = x[2] === team, opp = hm ? x[3] : x[2], ov = x[4] + x[5] > 2 ? 1 : 0;
    let w = Math.exp(-Math.abs((ELO[team] || 1500) - (ELO[opp] || 1500)) / 200); if (Math.abs(x[4] - x[5]) >= 3) w *= 0.5;
    sw += w; so += w * ov; act += ov; exp += pOver(HA * att[x[2]] * def[x[3]], AA * att[x[3]] * def[x[2]]);
  }
  return { n: g.length, w: sw ? Math.round(so / sw * 100) : 0, res: g.length ? Math.round((act - exp) / g.length * 100) : 0 };
}
// Quanto spesso la squadra segna e l'avversario subisce (stagione e ultime 5), con lieve prior verso la media
function empScore(team, opp, home) {
  const B = M.reduce((s, x) => s + (x[4] > 0) + (x[5] > 0), 0) / (2 * M.length);
  const rate = (g, f) => { const n = g.length, k = g.filter(f).length; return (k + 2 * B) / (n + 2); };
  const all = t => M.filter(x => x[2] === t || x[3] === t), ven = (t, h) => M.filter(x => (h ? x[2] : x[3]) === t).slice(0, 5);
  const scored = x => (x[2] === team ? x[4] : x[5]) > 0, conc = x => (x[2] === opp ? x[5] : x[4]) > 0;
  const s = 0.5 * rate(all(team), scored) + 0.5 * rate(ven(team, home), scored);
  const c = 0.5 * rate(all(opp), conc) + 0.5 * rate(ven(opp, !home), conc);
  return (s + c) / 2;
}

// ---------- Segnali ----------
const signalLabel = code => ({ O: tr('Over 2,5', 'Over 2.5'), U: tr('Under 2,5', 'Under 2.5'), G: 'Goal', NG: 'No goal' }[code] || code);
function odds(h, a, code) {
  const OD = ((LGCUR && LGCUR.ODDS) || {})[h + '-' + a] || {}, dc = (x, y) => (x && y ? 1 / (1 / x + 1 / y) : 0);
  return OD[code] || (code === '1X' ? dc(OD['1'], OD.X) : code === 'X2' ? dc(OD.X, OD['2']) : 0);
}

// Analizza una partita: probabilità, segnali scelti e frasi di motivazione
function analyze(h, a) {
  const md = model(h, a);
  const TRK = (LGCUR && LGCUR.TRK) || {};
  const okTrk = c => !(TRK[c] && TRK[c][1] <= TRK[c][2] + 2);
  const LV = (v, thr) => (v >= thr ? 'strong' : v >= thr - 3 ? 'soft' : '');
  const pick = c => c.find(x => x[2] === 'strong') || c.find(x => x[2] === 'soft');

  const c1 = [['1', 'good', LV(pc(md.p1), 60)], ['2', 'good', LV(pc(md.p2), 55)], ['1X', 'good', md.p1 > md.p2 ? LV(pc(md.p1 + md.px), 75) : ''], ['X2', 'good', md.p2 > md.p1 ? LV(pc(md.p2 + md.px), 75) : ''], ['X', 'good', LV(pc(md.px), 30)]].filter(x => x[2] && okTrk(x[0]));
  // Controllo storico sull'over e calibrazione verso la media del campionato
  const eo = (0.5 * overW(h, 't').w + 0.5 * overW(h, 'h', 5).w + 0.5 * overW(a, 't').w + 0.5 * overW(a, 'a', 5).w) / 200;
  const bo = (md.o + eo) / 2, odis = Math.abs(md.o - eo) > .12;
  const LO = M.filter(x => x[4] + x[5] > 2).length / M.length, LGG = M.filter(x => x[4] > 0 && x[5] > 0).length / M.length, cal = (p, b) => b + .3 * (p - b);
  const eh = empScore(h, a, true), ea = empScore(a, h, false), bh = (md.sh + eh) / 2, ba = (md.sa + ea) / 2, bt = bh * ba;
  const dis = Math.abs(md.sh - eh) > .12 || Math.abs(md.sa - ea) > .12;
  const ov = pc(cal(bo, LO)), gg = pc(cal(bt, LGG)), bO = pc(LO), bG = pc(LGG);
  const co = [['O', 'good', LV(ov, bO + 5)], ['U', 'bad', LV(100 - ov, 100 - bO + 5)]].filter(x => x[2] && okTrk(x[0]));
  const cg = [['G', 'good', Math.min(md.sh, eh, md.sa, ea) >= .72 ? LV(gg, bG + 5) : ''], ['NG', 'bad', LV(100 - gg, 100 - bG + 5)]].filter(x => x[2] && okTrk(x[0]));
  const k1 = pick(c1), ko = odis ? null : pick(co), kg = dis ? null : pick(cg);

  const mk = (k, market) => {
    if (!k) return null;
    const [code, cls, lv] = k, q = odds(h, a, code);
    if (q && q < 1.3) return null; // quota troppo bassa: non segnalata
    return { code, cls, lv, q, market, label: signalLabel(code), why: why(code), trk: TRK[code] };
  };

  // Frasi che motivano la giocata, solo con i dati a favore
  const FH = form(h, true).s, FA = form(a, false).s;
  const LGm = M.reduce((t, x) => t + x[4] + x[5], 0) / M.length, LX = Math.round(M.filter(x => x[4] === x[5]).length / M.length * 100);
  const eh_ = esc(h), ea_ = esc(a), inH = tr('in casa', 'at home'), inA = tr('in trasferta', 'away');
  const lastN = n => tr(`delle ultime ${n}`, `of the last ${n}`);
  function why(code) {
    const tot = md.lh + md.la;
    const W = (t, F, w) => F.w * 2 > F.n ? tr(`${t} ha vinto ${F.w} delle ultime ${F.n} ${w}`, `${t} won ${F.w} of the last ${F.n} ${w}`) : '';
    const Lo = (t, F, w) => F.w * 2 < F.n ? (F.w === 0 ? tr(`${t} non ha vinto nessuna delle ultime ${F.n} ${w}`, `${t} won none of the last ${F.n} ${w}`) : tr(`${t} ha vinto solo ${F.w} delle ultime ${F.n} ${w}`, `${t} won only ${F.w} of the last ${F.n} ${w}`)) : '';
    const J = arr => { arr = arr.filter(Boolean); return arr.length ? arr.join('; ') + '. ' : ''; };
    const imb = (t, F, w, p) => (F.l === 0 ? tr(`${t} non ha mai perso nelle ultime ${F.n} ${w}`, `${t} unbeaten in the last ${F.n} ${w}`) : tr(`${t} ha perso solo ${F.l} delle ultime ${F.n} ${w}`, `${t} lost only ${F.l} of the last ${F.n} ${w}`)) + tr(`; il modello lo stima imbattuto al ${p}%.`, `; the model rates them unbeaten at ${p}%.`);
    const xg = (t1, l1, t2, l2) => tr(`Gol attesi: ${t1} ${f1(l1)}, ${t2} ${f1(l2)}.`, `Expected goals: ${t1} ${f1(l1)}, ${t2} ${f1(l2)}.`);
    switch (code) {
      case '1': return J([W(eh_, FH, inH), Lo(ea_, FA, inA)]) + xg(eh_, md.lh, ea_, md.la);
      case '2': return J([W(ea_, FA, inA), Lo(eh_, FH, inH)]) + xg(ea_, md.la, eh_, md.lh);
      case '1X': return FH.l * 2 < FH.n ? imb(eh_, FH, inH, pc(md.p1 + md.px)) : tr(`Il modello stima ${eh_} imbattuto al ${pc(md.p1 + md.px)}%.`, `The model rates ${eh_} unbeaten at ${pc(md.p1 + md.px)}%.`);
      case 'X2': return FA.l * 2 < FA.n ? imb(ea_, FA, inA, pc(md.p2 + md.px)) : tr(`Il modello stima ${ea_} imbattuto al ${pc(md.p2 + md.px)}%.`, `The model rates ${ea_} unbeaten at ${pc(md.p2 + md.px)}%.`);
      case 'X': return tr(`Gol attesi quasi alla pari (${eh_} ${f1(md.lh)}, ${ea_} ${f1(md.la)}): partita equilibrata, pareggio stimato al ${pc(md.px)}%`, `Expected goals almost level (${eh_} ${f1(md.lh)}, ${ea_} ${f1(md.la)}): a balanced match, draw rated at ${pc(md.px)}%`) + (pc(md.px) > LX ? tr(`, sopra la media del campionato (${LX}%).`, `, above the league average (${LX}%).`) : '.');
      case 'O': case 'U': {
        const o = code === 'O', kh = o ? FH.ov : FH.n - FH.ov, ka = o ? FA.ov : FA.n - FA.ov, lb = o ? 'Over' : 'Under', p = [];
        if (kh * 2 > FH.n) p.push(tr(`${kh} delle ultime ${FH.n} di ${eh_} in casa`, `${kh} of ${eh_}'s last ${FH.n} home matches`));
        if (ka * 2 > FA.n) p.push(tr(`${ka} delle ultime ${FA.n} di ${ea_} in trasferta`, `${ka} of ${ea_}'s last ${FA.n} away matches`));
        const agree = o ? tot >= LGm : tot <= LGm;
        const s1 = agree
          ? tr(`Gol attesi in totale ${f1(tot)}, ${o ? 'sopra' : 'sotto'} la media del campionato (${f1(LGm)}).`, `Total expected goals ${f1(tot)}, ${o ? 'above' : 'below'} the league average (${f1(LGm)}).`)
          : tr(`Gol attesi in totale ${f1(tot)}, vicino alla media del campionato (${f1(LGm)}), ma lo storico pesato delle due squadre indica ${lb.toLowerCase()} al ${o ? pc(eo) : 100 - pc(eo)}%.`, `Total expected goals ${f1(tot)}, close to the league average (${f1(LGm)}), but the two teams' weighted record points to ${lb.toLowerCase()} at ${o ? pc(eo) : 100 - pc(eo)}%.`);
        return s1 + (p.length ? ` ${lb} ${tr('2,5 in', '2.5 in')} ${p.join(tr(' e in ', ' and in '))}.` : '');
      }
      case 'G': return J([FH.sc * 2 > FH.n ? tr(`${eh_} ha segnato in ${FH.sc} delle ultime ${FH.n} in casa`, `${eh_} scored in ${FH.sc} of the last ${FH.n} at home`) : '', FA.sc * 2 > FA.n ? tr(`${ea_} in ${FA.sc} delle ultime ${FA.n} in trasferta`, `${ea_} in ${FA.sc} of the last ${FA.n} away`) : '']) + tr(`Goal stimato al ${gg}%, contro una media di campionato del ${bG}%.`, `Both teams to score rated at ${gg}%, against a league average of ${bG}%.`);
      case 'NG': {
        const cl = (t, F, w) => { const d = F.n - F.sc; return d >= 2 && d >= F.cs ? tr(`${t} è rimasto a secco ${d} volte nelle ultime ${F.n} ${w}`, `${t} failed to score ${d} times in the last ${F.n} ${w}`) : F.cs >= 2 ? tr(`${t} non ha subito gol ${F.cs} volte nelle ultime ${F.n} ${w}`, `${t} kept ${F.cs} clean sheets in the last ${F.n} ${w}`) : ''; };
        return J([cl(eh_, FH, inH), cl(ea_, FA, inA)]) + tr(`No goal stimato al ${100 - gg}%, contro una media di campionato del ${100 - bG}%.`, `No goal rated at ${100 - gg}%, against a league average of ${100 - bG}%.`);
      }
    }
    return '';
  }

  const s1 = mk(k1, '1x2'), so = mk(ko, 'ou'), sg = mk(kg, 'gg');
  const r = { h, a, md, ov, gg, bh, ba, odis, dis, ob: cal(bo, LO), ggc: cal(bt, LGG), signals: [s1, so, sg].filter(Boolean), s1, so, sg };
  MD.push(r);
  return r;
}

// Chip di un segnale (con quota e, se il campionato è attivo, aggiunta alla schedina)
function signalChip(r, s, compact) {
  const key = `${matchId(LGK, r.h, r.a)}|${s.code}`;
  const q = s.q ? `<small class="q">${fq(s.q)}</small>` : '';
  const attrs = s.q ? ` data-schedina-add="${esc(key)}" data-sc-teams="${esc(r.h + ' — ' + r.a)}" data-sc-label="${esc(s.label)}" data-sc-q="${s.q}" role="button" tabindex="0" title="${tr('Aggiungi alla schedina', 'Add to bet slip')}"` : '';
  return `<span class="gp-sig ${s.cls} ${s.lv}${s.q ? ' gp-sig-add' : ''}"${attrs}>${esc(s.label)}${q}</span>`;
}

// "04.12 20:45" -> "Gio 04.12 · 20:45"
function fmtWhen(when) {
  const [d, hm] = when.split(' '), [dd, mm] = d.split('.').map(Number);
  const y = mm >= 7 ? 2026 : 2027, wd = t('weekdays')[new Date(y, mm - 1, dd).getDay()];
  return `${wd} ${d}${hm ? ' · ' + hm : ''}`;
}

// Trova campionato e partita da un id "campionato--casa-ospite"
function findMatch(id) {
  const [k, ms] = String(id || '').split('--');
  const L = LEAGUE_DATA[k]; if (!L || !ms) return null;
  const fx = L.FX.find(([, h, a]) => slug(h + '-' + a) === ms);
  return fx ? { k, when: fx[0], h: fx[1], a: fx[2] } : null;
}

// Imposta la larghezza delle barre dopo il render (con piccola animazione)
function growBars(root) {
  const bars = [...root.querySelectorAll('i[data-w]')];
  requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(b => (b.style.width = b.dataset.w + '%'))));
}

// Selettore 1X2 / Under-Over / Goal-No goal dentro ogni scheda
function initCardModes(root) {
  root.addEventListener('click', e => {
    const b = e.target.closest('.cmodes button[data-cm]'); if (!b) return;
    const c = b.closest('.card'); c.dataset.m = b.dataset.cm;
    c.querySelectorAll('.cmodes button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  });
}

function legendHTML(cls) {
  return `<div class="sleg ${cls || ''}"><span class="sg"><span class="good strong">1</span></span> <b>${tr('Segnale pieno', 'Strong signal')}</b>: ${tr('probabilità stimata sopra la soglia del modello.', "estimated probability above the model's threshold.")}<br><span class="sg"><span class="good soft">1</span></span> <b>${tr('Segnale tenue', 'Weak signal')}</b>: ${tr('probabilità più bassa, fino a 3 punti sotto la soglia. Va considerato con più cautela.', 'lower probability, up to 3 points below the threshold. Treat it with more caution.')}</div>`;
}

function verdictHTML(r, locked) {
  const { h, a, md } = r;
  if (locked) {
    return `<div class="verd2 locked"><div class="coming-soon"><div class="coming-soon-eyebrow">GreenPick PRO</div><h2>${tr('Segnali e quote in arrivo', 'Signals and odds coming soon')}</h2><p>${tr(`Le giocate segnalate dal modello per ${LGCUR.nome} arriveranno con l'abbonamento GreenPick PRO. Le statistiche qui sotto restano consultabili.`, `The model's picks for ${LGCUR.nome} are coming with a GreenPick PRO subscription. The stats below remain available.`)}</p></div></div>`;
  }
  const one = (s, market) => {
    if (!s) return '';
    const trk = s.trk ? `<em class="trk">${tr(`verifica ultime 2 stagioni: giusto ${s.trk[1]}% su ${s.trk[0]} casi (media ${s.trk[2]}%)`, `last 2 seasons check: right ${s.trk[1]}% of ${s.trk[0]} cases (average ${s.trk[2]}%)`)}</em>` : '';
    return `${signalChip(r, s)}<div class="why">${s.why}</div>${trk}`;
  };
  const dw = isDerby(h, a) ? `<div class="ncw">${tr('Derby: la forma conta meno. Su 3 stagioni di Serie A i derby hanno avuto il 43% di pareggi e il 26% di over; il modello ne tiene conto.', 'Derby: form matters less. Over 3 Serie A seasons derbies ended level 43% of the time and over 2.5 only 26%; the model accounts for it.')}</div>` : '';
  const ncw = dw + [h, a].map(n => [n, newCoach(n)]).filter(z => z[1]).map(([n, z]) => `<div class="ncw">⚠ ${esc(n)}: ${tr('nuovo allenatore', 'new coach')} ${esc(z.c.to)} ${z.n === 0 ? tr("all'esordio", 'making his debut') : tr(`da ${z.n} ${z.n === 1 ? 'partita' : 'partite'}`, `for ${z.n} ${z.n === 1 ? 'match' : 'matches'}`)}. ${tr('Dati meno affidabili: il modello ne riduce il peso.', 'Less reliable data: the model gives it less weight.')}</div>`).join('');
  const nsig = `<div class="vw">${tr('Dati contrastanti: nessun segnale', 'Conflicting data: no signal')}</div>`;
  return `<div class="verd2">
   <div class="m m1"><div class="vs1">${one(r.s1)}</div><div class="vn"><b>1</b> ${pc(md.p1)}% · <b>X</b> ${pc(md.px)}% · <b>2</b> ${pc(md.p2)}% · ${tr('risultato più probabile', 'most likely score')} <b>${md.best[1]}–${md.best[2]}</b> (${pc(md.best[0])}%)</div></div>
   <div class="m mo"><div class="vs1">${one(r.so)}</div><div class="vn">${r.so && r.so.code === 'U' ? `${signalLabel('U')} <b>${100 - r.ov}%</b>` : `${signalLabel('O')} <b>${r.ov}%</b>`} · ${tr('gol attesi', 'expected goals')} ${esc(h)} ${f1(md.lh)} + ${esc(a)} ${f1(md.la)} = <b>${f1(md.lh + md.la)}</b>${r.odis ? nsig : ''}</div></div>
   <div class="m mg"><div class="vs1">${one(r.sg)}</div><div class="vn">${r.sg && r.sg.code === 'NG' ? `No goal <b>${100 - r.gg}%</b>` : `${tr('Entrambe a segno', 'Both to score')} <b>${r.gg}%</b>`} · ${tr('segna', 'scores')} ${esc(h)} ${pc(r.bh)}% · ${tr('segna', 'scores')} ${esc(a)} ${pc(r.ba)}%${r.dis ? nsig : ''}</div></div>
   ${ncw}${legendHTML('vleg')}</div>`;
}

// ---------- Blocchi della scheda ----------
function duel(att, dfn, G, S, lam, col, home, dcol) {
  const rp = v => { const p = Math.round((v - 1) * 100); return `${p > 0 ? '+' : ''}${p}%`; };
  const avg = M.reduce((s, x) => s + (home ? x[4] : x[5]), 0) / M.length, MAXG = 3.5;
  const TS = form(att, false, true).s, own = pg(TS, TS.gf), po = Math.min(100, own / MAXG * 100);
  const pl = Math.min(100, lam / MAXG * 100), pa = avg / MAXG * 100, r = lam / avg, ro = own ? lam / own : 1;
  const v = r >= 1.2 ? [tr('Vantaggio attacco', 'Attack on top'), 'good'] : r <= .8 ? [tr('Vantaggio difesa', 'Defence on top'), 'bad'] : [tr('Equilibrio', 'Balanced'), 'mid'];
  const ctxA = home ? tr('Casa', 'Home') : tr('Trasferta', 'Away'), ctxD = home ? tr('Trasferta', 'Away') : tr('Casa', 'Home');
  const season = tr('Stagione', 'Season'), last5 = tr('ult. 5', 'last 5'), perG = tr('/g', '/m');
  const infoA = tr('Rendimento offensivo corretto per la qualità delle difese affrontate. Ogni gol segnato è confrontato con quelli che quella difesa concede in media: segnare contro una difesa solida pesa di più. Il valore esprime lo scostamento percentuale rispetto a una squadra media; un valore positivo indica un attacco sopra la media.', 'Attacking output adjusted for the quality of the defences faced. Each goal is compared with what that defence usually concedes: scoring against a solid defence counts for more. The value is the percentage gap from an average team; a positive value means an above-average attack.');
  const infoD = tr("Rendimento difensivo corretto per la qualità degli attacchi affrontati. Ogni gol subito è confrontato con quelli che quell'attacco segna in media: subire da un attacco prolifico pesa di meno. Il valore esprime lo scostamento percentuale rispetto a una squadra media; un valore negativo indica una difesa che concede meno della media.", 'Defensive output adjusted for the quality of the attacks faced. Each goal conceded is compared with what that attack usually scores: conceding to a prolific attack counts for less. The value is the percentage gap from an average team; a negative value means a defence that concedes less than average.');
  const weighted = tr('Pesato sugli avversari', 'Opponent-adjusted');
  const vs = r >= 1 ? tr(`${Math.round((r - 1) * 100)}% sopra`, `${Math.round((r - 1) * 100)}% above`) : tr(`${Math.round((1 - r) * 100)}% sotto`, `${Math.round((1 - r) * 100)}% below`);
  const usual = Math.abs(ro - 1) < .08 ? tr('in linea', 'in line') : ro > 1 ? tr(`segnerà di più (+${Math.round((ro - 1) * 100)}%): l'avversario lo aiuta`, `will score more (+${Math.round((ro - 1) * 100)}%): the opponent helps`) : tr(`segnerà di meno (−${Math.round((1 - ro) * 100)}%): l'avversario lo frena`, `will score less (−${Math.round((1 - ro) * 100)}%): the opponent holds it back`);
  return `<div class="duel"><div class="dl" style="--tc:${col}"><i class="tag">${tr('Attacco', 'Attack')}</i><b>${esc(att)}</b><span class="adj">${weighted} <details class="pinfo"><summary aria-label="info">i</summary><div>${infoA}</div></details>: <strong>${rp(RAT.att[att])}</strong></span><span>${season} ${G.av}${perG} · <strong>${ord(G.ar)}</strong></span><span>${ctxA} ${last5} ${S.av}${perG} · <strong>${ord(S.ar)}</strong></span></div>
  <div class="dm"><div class="ga2">${tr('Gol attesi', 'Expected goals')} ${esc(att)}: <b>${f1(lam)}</b></div>
   <div class="gbar"><i style="width:${pl}%;background:${col}"></i><u style="left:${pa}%"></u><u class="own" style="left:${po}%;--tc:${col}"></u></div>
   <div class="gsc"><span>0</span><span>1</span><span>2</span><span>3</span></div>
   <div class="gleg"><span><u></u>${tr('media campionato', 'league average')} ${home ? tr('in casa', 'at home') : tr('in trasferta', 'away')} ${f1(avg)}</span><span><u class="own" style="--tc:${col}"></u>${tr('media', 'average')} ${esc(att)} ${f1(own)}</span></div><div class="verd ${v[1]}">${v[0]}: ${vs} ${tr('la media del campionato', 'the league average')}</div><div class="vown">${tr('Rispetto al suo solito', 'Compared with its usual output')}: ${usual}</div></div>
  <div class="dr" style="--tc:${dcol}"><i class="tag">${tr('Difesa', 'Defence')}</i><b>${esc(dfn)}</b><span class="adj">${weighted} <details class="pinfo r"><summary aria-label="info">i</summary><div>${infoD}</div></details>: <strong>${rp(RAT.def[dfn])}</strong></span><span>${season} ${G.dv}${perG} · <strong>${ord(G.dr)}</strong></span><span>${ctxD} ${last5} ${S.dv}${perG} · <strong>${ord(S.dr)}</strong></span></div></div>`;
}

function crossHTML(h, a, md, H, A) {
  const HT = form(h, false, true).s, AT = form(a, false, true).s;
  return `<div class="cross m mo mg"><div class="bcap xcap">${tr('Incroci · attacco contro difesa', 'Matchups · attack vs defence')} <details class="xinfo"><summary aria-label="info">i</summary><ul class="xexp"><li><span class="xb"></span><b>${tr('Barra', 'Bar')}:</b> ${tr('gol attesi dalla squadra che attacca contro quella difesa', 'goals expected from the attacking team against that defence')}</li><li><span class="xk"></span><b>${tr('Tacca nera', 'Black mark')}:</b> ${tr('media del campionato. Oltre la tacca, partita da più gol del normale', 'league average. Past the mark, more goals than usual')}</li><li><span class="xo"></span><b>${tr('Tacca colorata', 'Coloured mark')}:</b> ${tr("media della squadra che attacca. Indica se l'avversario la aiuta o la frena", 'average of the attacking team. Shows whether the opponent helps or holds it back')}</li></ul></details></div>
  ${duel(h, a, { av: f1(pg(HT, HT.gf)), dv: f1(pg(AT, AT.ga)), ar: RK.t[h].gf, dr: RK.t[a].ga }, { av: f1(pg(H.s, H.s.gf)), dv: f1(pg(A.s, A.s.ga)), ar: RK.h[h].gf, dr: RK.a[a].ga }, md.lh, 'var(--hc)', true, 'var(--ac)')}
  ${duel(a, h, { av: f1(pg(AT, AT.gf)), dv: f1(pg(HT, HT.ga)), ar: RK.t[a].gf, dr: RK.t[h].ga }, { av: f1(pg(A.s, A.s.gf)), dv: f1(pg(H.s, H.s.ga)), ar: RK.a[a].gf, dr: RK.h[h].ga }, md.la, 'var(--ac)', false, 'var(--hc)')}
  </div>`;
}

function sideHTML(t, F, home) {
  const c = CHS.find(z => z.t === t);
  const blocks = [[F, tr(`Ultime ${F.s.n} ${home ? 'in casa' : 'in trasferta'}`, `Last ${F.s.n} ${home ? 'at home' : 'away'}`), home ? 'th' : 'ta'], [form(t, false, true, 5), tr('Ultime 5 totali', 'Last 5 overall'), 'tt']];
  return `<div class="side ${home ? 'home' : 'away'}"><div class="hd"><h3>${esc(t)}</h3>${coachSub(c, F)}</div><div class="forms">${blocks.map(([G, ttl, cl]) => `<div class="fg"><div class="sub"><b class="${cl}">${ttl}</b><span>${G.s.w}${labR('W')} ${G.s.dr}${labR('D')} ${G.s.l}${labR('L')}</span></div><div class="form">${G.g.map((x, j) => `${c && cut(G, c) === j ? `<span class="cmk" title="${tr('Cambio allenatore', 'Coaching change')}: ${esc(c.to)}">↑</span>` : ''}<span class="chip ${x.r}" tabindex="0" data-i="${x.i}">${labR(x.r)}</span>`).join('')}</div></div>`).join('')}</div>
  <table>${F.g.map((x, j) => `${c && cut(F, c) === j ? crow(c) : ''}<tr><td class="dt">${tr('G', 'MD')}${x.gw} · ${esc(x.d)}</td><td class="op">${home ? 'vs ' : '@ '}${esc(x.op)}</td><td class="n">${x.f}–${x.a}</td><td class="ou ${x.f + x.a > 2.5 ? 'o' : 'u'}">${x.f + x.a > 2.5 ? 'O' : 'U'}</td><td class="res"><span class="chip ${x.r}" tabindex="0" data-i="${x.i}" style="width:22px;height:22px;font-size:12px">${labR(x.r)}</span></td></tr>`).join('')}</table></div>`;
}

function h2hHTML(r, HS, AS, locked) {
  const { h, a } = r;
  const HT = form(h, false, true).s, AT = form(a, false, true).s, P = (s, k) => (s.n ? Math.round(s[k] / s.n * 100) : 0);
  const rows = [['ov', tr('Over 2,5', 'Over 2.5'), 'mo'], ['sc', tr('A segno', 'Scored'), 'mg'], ['cs', tr('Porta inviolata', 'Clean sheet'), 'mg']];
  const OH = overW(h, 'h', 5), OA = overW(a, 'a', 5), OHT = overW(h, 't'), OAT = overW(a, 't');
  const rs = v => `${v > 0 ? '+' : ''}${v} pt`, sea = tr('stag.', 'season'), vsexp = tr('vs attese', 'vs expected');
  const body = rows.map(([k, lb, mc]) => {
    const isO = k === 'ov';
    const hv = isO ? OH.w : P(HS, k), av = isO ? OA.w : P(AS, k), ht = isO ? OHT.w : P(HT, k), at = isO ? OAT.w : P(AT, k), mix = Math.round((0.3 * hv + 0.7 * ht + 0.3 * av + 0.7 * at) / 2);
    const right = isO ? (locked ? '' : `${tr('previsione', 'forecast')} ${pc(r.ob)}%`) : `${tr('combinato', 'combined')} ${mix}%`;
    return `<div class="hr m ${mc}"><div class="hv${hv > av ? ' win' : ''}"><b>${hv}%</b><small>${sea} ${ht}%</small>${isO ? `<small class="res ${OHT.res >= 8 ? 'up' : OHT.res <= -8 ? 'dn' : ''}">${vsexp} ${rs(OHT.res)}</small>` : ''}</div>
      <div class="hb l"><i style="width:${hv}%;background:var(--hc)"></i><u style="right:${ht}%"></u></div>
      <div class="hm"><span>${lb}${isO ? tr(' pesato', ' weighted') : ''}</span><small>${right}</small></div>
      <div class="hb r"><i style="width:${av}%;background:var(--ac)"></i><u style="left:${at}%"></u></div>
      <div class="hv r${av > hv ? ' win' : ''}"><b>${av}%</b><small>${sea} ${at}%</small>${isO ? `<small class="res ${OAT.res >= 8 ? 'up' : OAT.res <= -8 ? 'dn' : ''}">${vsexp} ${rs(OAT.res)}</small>` : ''}</div></div>`;
  }).join('');
  return `<div class="h2h"><div class="m mo mg"><div class="bcap">${tr(`Confronto · ${esc(h)} ultime 5 in casa contro ${esc(a)} ultime 5 in trasferta`, `Comparison · ${esc(h)} last 5 at home vs ${esc(a)} last 5 away`)}</div>
    <div class="hleg"><span><i class="lg1"></i>${tr('ultime 5 casa/trasferta', 'last 5 home/away')}</span><span><i class="lg2"></i>${tr('stagione', 'season')}</span></div>${body}</div>
    <div class="bcap simcap">${tr('Contro avversari simili · fasce di forza', 'Against similar opponents · strength tiers')} (<a class="tocl" href="campionato.html?id=${encodeURIComponent(LGK)}#classifica-section">${tr('rating Elo attuale', 'current Elo rating')} →</a>)</div><div class="sims">${simBlock(h, a, 'l')}${simBlock(a, h, 'r')}</div></div>`;
}

// Scheda completa della partita
function cardHTML(when, h, a, locked) {
  const H = form(h, true), A = form(a, false);
  const HT = form(h, false, true).s, AT = form(a, false, true).s;
  const r = analyze(h, a);
  const row = (cap, hs, as, hr, ar, tot) => `<div class="bcap">${cap}</div><div class="bl"><span>${tot ? tr(`${hs.pts} punti in ${hs.n} gare`, `${hs.pts} pts in ${hs.n} games`) : tr(`${hs.pts}/${hs.n * 3} punti`, `${hs.pts}/${hs.n * 3} pts`)} · ${f1(hs.ppg)} ${tr('a partita', 'per game')} <em>(${ord(hr)})</em></span><span>${tot ? tr(`${as.pts} punti in ${as.n} gare`, `${as.pts} pts in ${as.n} games`) : tr(`${as.pts}/${as.n * 3} punti`, `${as.pts}/${as.n * 3} pts`)} · ${f1(as.ppg)} ${tr('a partita', 'per game')} <em>(${ord(ar)})</em></span></div><div class="bar${tot ? ' tot' : ''}"><div class="bh"><i data-w="${pct(hs)}"></i></div><div class="ba"><i data-w="${pct(as)}"></i></div></div>`;
  return `<section class="card" data-m="1x2" style="--hc:${tcol(h)};--ac:${tcol(a)}">
  <div class="head"><h2 class="hn">${flag(h)}<span>${esc(h)}</span></h2><span class="vs">–</span><h2 class="an"><span>${esc(a)}</span>${flag(a)}</h2></div>
  <div class="cmodes" role="tablist" aria-label="${tr('Tipo di giocata', 'Market')}"><button data-cm="1x2" role="tab" class="on">1X2</button><button data-cm="ou" role="tab">Under / Over</button><button data-cm="gg" role="tab">Goal / No goal</button></div>
  <div class="m m1">${row(tr(`Ultime 5 · ${esc(h)} in casa, ${esc(a)} in trasferta`, `Last 5 · ${esc(h)} at home, ${esc(a)} away`), H.s, A.s, RK.h[h].pts, RK.a[a].pts, false)}${row(tr('Classifica generale', 'Overall table'), HT, AT, RK.t[h].pts, RK.t[a].pts, true)}</div>
  ${verdictHTML(r, locked)}
  ${crossHTML(h, a, r.md, H, A)}
  <div class="cols">${sideHTML(h, H, true)}${sideHTML(a, A, false)}</div>${h2hHTML(r, H.s, A.s, locked)}</section>`;
}

// ---------- Classifica ----------
function standings() {
  const T = {}; const g = n => T[n] ?? (T[n] = { n, pg: 0, v: 0, p: 0, s: 0, gf: 0, gs: 0, pt: 0 });
  for (const x of M) {
    const h = g(x[2]), a = g(x[3]); h.pg++; a.pg++; h.gf += x[4]; h.gs += x[5]; a.gf += x[5]; a.gs += x[4];
    if (x[4] > x[5]) { h.v++; a.s++; h.pt += 3; } else if (x[4] < x[5]) { a.v++; h.s++; a.pt += 3; } else { h.p++; a.p++; h.pt++; a.pt++; }
  }
  return Object.values(T).sort((a, b) => b.pt - a.pt || (b.gf - b.gs) - (a.gf - a.gs) || b.gf - a.gf || a.n.localeCompare(b.n));
}
function eloInfoText() {
  return tr("Il rating Elo è un indice di forza relativa che si aggiorna dopo ogni incontro. Ogni squadra parte da 1500 punti; dopo ciascuna partita il punteggio varia in funzione dello scarto tra il risultato ottenuto e quello atteso, stimato in base ai rating delle due squadre. Un risultato superiore alle attese, come una vittoria contro un avversario più quotato, produce un incremento rilevante; uno in linea con le attese, una variazione contenuta. Il calcolo tiene conto anche del fattore campo e del margine di vittoria. A differenza della classifica, che somma i punti senza distinguere gli avversari, l'Elo pondera ogni risultato in base al valore dell'avversario. Le fasce di forza usate nelle schede sono i quattro gruppi in cui le squadre sono divise per rating.",
    "The Elo rating is a relative strength index updated after every match. Each team starts at 1500 points; after each match the score moves according to the gap between the actual result and the expected one, estimated from the two teams' ratings. A result above expectations, such as a win against a stronger side, brings a sizeable gain; a result in line with expectations, a small change. Home advantage and winning margin are also taken into account. Unlike the table, which adds up points regardless of the opponent, Elo weighs every result by the strength of the opponent. The strength tiers used in the match cards are the four groups teams are split into by rating.");
}

// Note su dati, quote e cambi di allenatore
function leagueNotesHTML(k) {
  const L = LEAGUE_DATA[k], last = Math.max(...L.M.map(x => x[0])), notes = [];
  notes.push(tr(`Dati completi delle giornate 1–${last}.`, `Full data for matchdays 1–${last}.`));
  if (!Object.keys(L.TRK || {}).length) notes.push(tr('Per questo campionato non ci sono dati storici con cui verificare il modello: sotto i segnali manca la percentuale di volte in cui sono stati giusti e tutte le squadre partono dagli stessi rating. I segnali vanno presi con più cautela.', 'There is no historical data to test the model for this league: signals show no hit rate and all teams start from the same ratings. Treat signals with more caution.'));
  if (Object.keys(L.ODDS || {}).length) notes.push(tr(`Quote ${L.QUOTE.book} pre-partita, rilevate il ${L.QUOTE.data}: possono cambiare. Dove manca, la quota di 1X e X2 è ricavata dalle quote 1X2. Non sono segnalate le giocate con quota sotto 1,30.`, `${L.QUOTE.book} pre-match odds, collected on ${L.QUOTE.data}: they may change. Where missing, 1X and X2 odds are derived from the 1X2 odds. Picks priced below 1.30 are not shown.`));
  if ((L.CH || []).length) notes.push(tr('Cambi di allenatore (la scheda mostra l’ultimo per squadra): ', 'Coaching changes (cards show the latest per team): ') + L.CH.map(c => `${esc(c.t)} (${esc(c.from)} → ${esc(c.to)}, ${esc(c.d)})`).join(', ') + '. ' + tr('La freccia ↑ segna il cambio: le gare sopra sono con il nuovo tecnico.', 'The ↑ arrow marks the change: matches above it are under the new coach.'));
  notes.push(tr('Nel riquadro che si apre sui risultati compaiono punti e posizione in classifica delle due squadre prima della partita.', 'The box that opens on each result shows both teams’ points and table position before the match.'));
  return `<ul class="notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>`;
}

// ---------- Riquadro sui risultati ----------
function initResultTooltip(root) {
  let tip = document.getElementById('gp-tip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'gp-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  const before = (team, d) => {
    const k = ck(d), T = {}; let p = 0, n = 0;
    const add = (t, pt, gf, ga) => { const r = T[t] || (T[t] = { p: 0, gd: 0, gf: 0 }); r.p += pt; r.gd += gf - ga; r.gf += gf; };
    M.forEach(x => {
      add(x[2], 0, 0, 0); add(x[3], 0, 0, 0); if (ck(x[1]) >= k) return;
      const ph = x[4] > x[5] ? 3 : x[4] === x[5] ? 1 : 0, pa = x[5] > x[4] ? 3 : x[4] === x[5] ? 1 : 0;
      add(x[2], ph, x[4], x[5]); add(x[3], pa, x[5], x[4]);
      if (x[2] === team) { n++; p += ph; } else if (x[3] === team) { n++; p += pa; }
    });
    const o = Object.keys(T).sort((a, b) => T[b].p - T[a].p || T[b].gd - T[a].gd || T[b].gf - T[a].gf);
    return { p, n, pos: o.indexOf(team) + 1 };
  };
  const show = el => {
    const x = M[+el.dataset.i]; if (!x) return;
    const bh = before(x[2], x[1]), ba = before(x[3], x[1]);
    const line = (t, b) => `<div><b>${esc(t)}</b>: ${tr(`${b.pos}° posto`, `${ord(b.pos)} place`)} · ${b.p} pt (${b.n} ${tr('g', 'm')})</div>`;
    tip.innerHTML = `<div class="m">${tr('Giornata', 'Matchday')} ${x[0]} · ${esc(x[1])}</div><div class="sc">${esc(x[2])} ${x[4]}–${x[5]} ${esc(x[3])}</div><div class="m">${tr('Classifica prima della gara', 'Table before the match')}</div>${line(x[2], bh)}${line(x[3], ba)}`;
    const rc = el.getBoundingClientRect(); tip.classList.add('on');
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let l = rc.left + rc.width / 2 - tw / 2; l = Math.max(8, Math.min(l, innerWidth - tw - 8));
    let tp = rc.top - th - 8; if (tp < 8) tp = rc.bottom + 8;
    tip.style.left = l + 'px'; tip.style.top = tp + 'px';
  };
  const hide = () => tip.classList.remove('on');
  root.addEventListener('mouseover', e => { const c = e.target.closest('.chip[data-i]'); c ? show(c) : hide(); });
  root.addEventListener('mouseleave', hide);
  root.addEventListener('focusin', e => { const c = e.target.closest('.chip[data-i]'); if (c) show(c); });
  root.addEventListener('focusout', hide);
  root.addEventListener('click', e => { const c = e.target.closest('.chip[data-i]'); if (c) show(c); });
  addEventListener('scroll', hide, { passive: true });
}

// Chiude i riquadri "i" aperti quando si clicca altrove
document.addEventListener('click', e => {
  document.querySelectorAll('details.xinfo[open],details.pinfo[open],details.einfo[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
});
