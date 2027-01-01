{
const $ = id => document.getElementById(id), KEY = 'dozreact.v1', HKEY = 'dozreact.hist', MAX = 10000, { num } = Calc;
const fmt = x => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: x < 1 ? 3 : x < 10 ? 2 : x < 1000 ? 1 : 0 }).format(x);
const hour = t => { const d = new Date(t), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${h}`; };
let uid = Date.now();
const reagent = name => ({ id: ++uid, name, ml: '', s: '', c: '', target: '', price: '', at: 0, dirty: 0 });
// Ordre de suivi demandé à l'usine.
const ORDER = ['NaSH', 'SIBX', 'Dolomite depressant', 'Moussant', 'Rinkalore', 'Xanthate'];
let fromV = 4;
let st = { v: 4, calm: false, F: '', fAt: 0, C: '', lab: {}, ORP: '', oAt: 0, oDirty: 0, dol: '', dDirty: 0, lo: '300', hi: '350', cAt: 0, cDirty: 0, next: '', plan: null, chr: null, saved: 0,
  list: ORDER.map(reagent) };
// Données de la première version d'essai : tout ramener en g/L et en t/h.
function toV2(o) {
  const txt = x => x > 0 ? String(+x.toFixed(4)).replace('.', ',') : '';
  if (!o.fAt) o.F = '';
  if (num(o.H) !== 1) o.C = txt(num(o.C) / num(o.H));
  for (const r of o.list) {
    if (r.unit === 'mv') r.c = txt(num(r.c) * 10);
    if (r.unit === 'mm') r.c = txt(num(r.c) * 10 * num(r.d));
    delete r.unit; delete r.d;
  }
  delete o.H; delete o.tab;
}
const isGD = n => String(n).trim().toUpperCase() === 'GD';
function upgrade(o) {
  fromV = o.v || 1;
  if (!o.v) toV2(o);
  if (fromV < 4) o.list.forEach(r => { if (isGD(r.name)) r.name = 'Dolomite depressant'; });
  if (!(o.v >= 3)) {
    // Ajoute les réactifs manquants et trie une seule fois ; l'ordre choisi ensuite est respecté.
    const key = r => ORDER.findIndex(n => n.toLowerCase() === r.name.trim().toLowerCase()), rank = r => key(r) < 0 ? ORDER.length : key(r);
    o.list = o.list.filter(r => r.name !== 'Silicate de sodium' || r.ml || r.s || r.c || r.target);
    for (const [i, n] of ORDER.entries()) if (!o.list.some(r => key(r) === i)) o.list.push(reagent(n));
    o.list.sort((x, y) => rank(x) - rank(y));
  }
  o.v = 4;
  return o;
}
try { const o = JSON.parse(localStorage.getItem(KEY));
  if (o && Array.isArray(o.list)) st = { ...st, ...upgrade(o), list: o.list.map(r => ({ ...reagent(''), ...r })) }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

// Historique : du plus ancien au plus récent. « dirty » = heure d'une saisie pas encore enregistrée.
let hist = [];
try { const o = JSON.parse(localStorage.getItem(HKEY)); if (Array.isArray(o)) hist = o; } catch {}
if (fromV < 4 && hist.some(e => isGD(e.n))) { hist.forEach(e => { if (isGD(e.n)) e.n = 'Dolomite depressant'; }); saveHist(); }
function saveHist() {
  if (hist.length > MAX) hist = hist.slice(-MAX);
  try { localStorage.setItem(HKEY, JSON.stringify(hist)); return true; }
  catch { toast('Mémoire pleine : historique non enregistré', null); return false; }
}
if (Calc.stamp(hist)) saveHist();
// Consigne ORP, toujours dans l'ordre minimum, maximum.
function band() { const a = num(st.lo), b = num(st.hi); return a > 0 && b > a ? [a, b] : [300, 350]; }
function record(except) {
  const add = [], F = num(st.F), C = num(st.C), at = t => Math.max(t, st.fAt); // le calcul date de la dernière donnée saisie, tonnage compris
  for (const r of st.list) {
    if (!r.dirty || r.id === except) continue;
    const x = compute(r); if (!(x.dose > 0)) continue;
    add.push({ i: ++uid, t: at(r.dirty), k: 'd', n: r.name.trim() || 'Sans nom', ml: num(r.ml), s: num(r.s), c: num(r.c), F, v: x.dose });
    r.dirty = 0;
  }
  if (st.cDirty && except !== 'C' && pos(C) && pos(F) && C <= F) {
    add.push({ i: ++uid, t: at(st.cDirty), k: 'p', n: 'Mass pull', C, F, v: Calc.pull(C, F) }); st.cDirty = 0; }
  const O = num(st.ORP), D = num(st.dol), [lo, hi] = band();
  if (st.oDirty && except !== 'ORP' && pos(O) && O <= 1000 && pos(F)) { add.push({ i: ++uid, t: at(st.oDirty), k: 'm', n: 'ORP', u: 'mV', F, v: O, lo, hi }); st.oDirty = 0; }
  if (st.dDirty && except !== 'dol' && pos(D) && D <= 100 && pos(F)) { add.push({ i: ++uid, t: at(st.dDirty), k: 'm', n: 'Dolomite alimentation', u: '%', F, v: D }); st.dDirty = 0; }
  if (!add.length) return;
  hist = hist.concat(add).sort((a, b) => a.t - b.t); Calc.stamp(hist); saveHist(); save();
  if (!$('hist').hidden) drawHist();
  tick();
}

const pos = v => v > 0;
function mark(el, v) { el.setAttribute('aria-invalid', v !== null && !pos(v)); }

function compute(r) {
  const F = num(st.F), ml = num(r.ml), s = num(r.s), c = num(r.c), t = num(r.target);
  const miss = [['volume', ml], ['temps', s], ['concentration', c], ['tonnage', F]].filter(x => x[1] === null).map(x => x[0]);
  const bad = [s, c, F].some(v => v !== null && !pos(v)) || Number.isNaN(ml);
  return { miss, bad, flow: ml / s * 3.6,
    dose: !bad && !miss.length ? Calc.dose(ml, s, c, F) : null,
    goal: [s, c, F, t].every(pos) ? Calc.volume(t, s, c, F) : null };
}

const field = (r, k, label) => `<label class="f" for="${k}${r.id}">${label}<input id="${k}${r.id}" data-k="${k}" inputmode="decimal" autocomplete="off"></label>`;
// Une couleur fixe par réactif (8 au plus, puis gris), reprise par la pastille et l'anneau.
const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], GREY = '#8b93a5';
function paint() { for (const r of st.list) if (!(r.col >= 0)) { const i = HUES.findIndex((_, j) => !st.list.some(x => x.col === j)); r.col = i < 0 ? 99 : i; } }
const hue = r => HUES[r.col] || GREY;

function draw() {
  paint();
  $('list').innerHTML = st.list.map(r => `<article class="card" data-id="${Number(r.id)}">
    <div class="head"><i class="dot" style="background:${hue(r)}"></i><input class="name" id="name${Number(r.id)}" data-k="name" aria-label="Nom du réactif" autocomplete="off" placeholder="Nom du réactif">
      <div class="out" aria-live="polite"><div class="dose"><span class="v"></span> <small>g/t</small></div></div></div>
    <div class="grid">${field(r, 'ml', 'Volume (mL)')}${field(r, 's', 'Temps (s)')}${field(r, 'c', 'Conc. (g/L)')}</div>
    <div class="line"><p class="note"></p><button class="tm">Chronomètre</button></div><div class="chr" hidden></div>
    <details><summary>Dose visée, prix, suppression</summary>${field(r, 'target', 'Dose visée (g/t)')}<p class="note goal"></p>${field(r, 'price', 'Prix ($ par kg)')}<p class="note">${refNote(r)}</p>${refPrice(r) ? `<button class="btn more ref">Utiliser ${fmt(refPrice(r).v)} $/kg</button>` : ''}<button class="btn del">Supprimer ce réactif</button></details>
  </article>`).join('');
  for (const el of $('list').querySelectorAll('[data-k]')) el.value = find(el)[el.dataset.k] ?? '';
  drawChr(); update();
}
const find = el => st.list.find(r => r.id === Number(el.closest('article').dataset.id));

// Garde-fou : signale sans bloquer une valeur peu vraisemblable ou un saut par rapport à la dernière dose enregistrée.
function doubt(r, x) {
  if (num(r.c) > 1500) return 'Concentration très élevée pour des g/L. Vérifiez.';
  if (!(x.dose > 0)) return '';
  let p = null; for (let i = hist.length - 1; i >= 0 && !p; i--) if (hist[i].k === 'd' && hist[i].n === r.name.trim() && (r.dirty || hist[i].t < r.at)) p = hist[i];
  const k = p ? x.dose / p.v : 1;
  return k >= 2.5 || k <= .4 ? `Très différent de la dernière dose (${fmt(p.v)} g/t). Vérifiez volume, temps, concentration et tonnage.` : '';
}
function update() {
  const F = num(st.F); mark($('F'), F); ring(); sulf(); drawPlan(); drawCost();
  const old = Date.now() - st.fAt > 2 * 36e5;
  $('ok').hidden = !old || !pos(F);
  $('askT').textContent = !pos(F) ? 'Saisissez le tonnage alimenté.' : old ? `Toujours ${fmt(F)} t/h ?` : `Tonnage confirmé ${hour(st.fAt)}`;
  for (const a of $('list').children) {
    const r = find(a), x = compute(r), n = a.querySelector('.note');
    for (const k of ['s', 'c', 'target', 'price']) mark(a.querySelector(`[data-k=${k}]`), num(r[k]));
    a.querySelector('[data-k=ml]').setAttribute('aria-invalid', Number.isNaN(num(r.ml)));
    a.querySelector('.v').textContent = x.dose === null ? '–' : fmt(x.dose);
    const d = x.bad ? '' : doubt(r, x);
    n.className = 'note' + (x.bad || d ? ' bad' : '');
    n.textContent = d || (x.bad ? 'Vérifiez la valeur en rouge : il faut un nombre supérieur à 0.' : (x.miss.length ? 'Il manque : ' + x.miss.join(', ') : `Débit ${fmt(x.flow)} L/h` + (r.at ? `, mesuré ${hour(r.at)}` : '')));
    const keep = !d && !x.bad && x.miss.join() === 'volume' && active()?.rows.find(y => y.id === r.id);
    if (keep) n.textContent = `À prélever pour garder ${fmt(keep.v)} g/t : ${vol(volFor(keep, F))} mL en ${fmt(now(keep).s)} s.`;
    a.querySelector('.goal').textContent = x.goal === null ? 'Indique le volume à recueillir pour atteindre cette dose.' : `Réglez à ${fmt(x.goal)} mL en ${fmt(num(r.s))} s.`;
  }
  const C = num(st.C), ok = pos(C) && pos(F), p = ok ? Calc.pull(C, F) : null, over = p > 100, n = $('mpn');
  mark($('C'), C);
  $('mp').textContent = ok && !over ? fmt(p) + ' %' : '– %';
  n.className = 'note' + (over ? ' bad' : '');
  n.textContent = over ? 'Le concentré dépasse l’alimentation. Vérifiez C et le tonnage.' : ok && st.cAt ? `C saisi ${hour(st.cAt)}` : '';
  n.hidden = !n.textContent;
}

// Changement de consigne de tonnage (t/h sec) : volumes à prélever pour garder les mêmes doses en g/t.
const DAY = 864e5, vol = x => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: x < 10 ? 2 : x < 100 ? 1 : 0 }).format(x);
// Plan en cours : valable 24 h, et seulement tant que le tonnage diffère de celui de départ.
const active = () => st.plan && Date.now() - st.plan.at < DAY && pos(num(st.F)) && num(st.F) !== st.plan.from ? st.plan : null;
// Temps et concentration du moment s'ils sont saisis, sinon ceux de la mesure de référence.
const now = y => { const r = st.list.find(r => r.id === y.id), s = num(r?.s), c = num(r?.c); return { r, s: pos(s) ? s : y.s, c: pos(c) ? c : y.c }; };
const volFor = (y, F) => { const { s, c } = now(y); return Calc.volume(y.v, s, c, F); };
// Doses de référence au tonnage F : plan en cours d'abord (pas de dérive si la consigne change deux fois), puis mesure affichée, puis dernière mesure enregistrée à ce tonnage.
function refs(F, live) {
  const p = active();
  return st.list.map(r => {
    const old = p?.rows.find(y => y.id === r.id); if (old) return old;
    const x = compute(r); if (live && x.dose > 0 && F === num(st.F)) return { id: r.id, v: x.dose, ml: num(r.ml), s: num(r.s), c: num(r.c), F, t: r.at, odd: !!doubt(r, x) };
    const e = hist.findLast(e => e.k === 'd' && e.n === r.name.trim() && e.F === F && Date.now() - e.t < 7 * DAY);
    return e && { id: r.id, v: e.v, ml: e.ml, s: e.s, c: e.c, F, t: e.t };
  }).filter(Boolean);
}
function pullRef(F, live) { const p = active(), C = num(st.C);
  return p?.pull ?? (live && pos(C) && C <= F ? Calc.pull(C, F) : hist.findLast(e => e.k === 'p' && e.F === F && Date.now() - e.t < 7 * DAY)?.v ?? null); }
function drawPlan() {
  const F = num(st.F), N = num(st.next), p = active(), ask = st.next !== '', to = ask ? N : F;
  mark($('next'), N);
  const ready = ask ? pos(N) && pos(F) && N !== F : !!p, rows = !ready ? [] : ask ? refs(F, true) : p.rows.filter(y => now(y).r);
  const from = p ? p.from : F, k = ready ? to / from : 1;
  $('pt').textContent = p ? `Tonnage passé de ${fmt(p.from)} à ${fmt(F)} t/h` : 'Changer la consigne de tonnage';
  $('pn').className = 'note' + (ask && (N !== null && !pos(N) || ready && (k > 2 || k < .5)) ? ' bad' : '');
  $('pn').textContent = !ask && !p ? 'Saisissez la nouvelle consigne : l’app donne le volume de chaque réactif pour garder les mêmes doses.'
    : ask && !pos(N) ? 'Il faut un nombre supérieur à 0.' : !pos(F) ? 'Saisissez d’abord le tonnage actuel, en haut.' : ask && N === F ? 'C’est déjà le tonnage actuel.'
    : !rows.length ? `Aucune dose connue à ${fmt(F)} t/h. Saisissez d’abord une mesure.`
    : k > 2 || k < .5 ? 'Écart de tonnage très grand. Vérifiez la valeur.' : `Volumes à prélever à ${fmt(to)} t/h pour garder les doses de ${fmt(from)} t/h :`;
  $('pr').innerHTML = rows.map(y => { const { r, s } = now(y), x = compute(r), done = !ask && r.at > p.at && x.dose > 0, gap = done ? (x.dose / y.v - 1) * 100 : 0;
    const say = !done ? `${fmt(y.v)} g/t, avant ${vol(y.ml)} mL en ${fmt(y.s)} s` + (Date.now() - y.t > 2 * 36e5 ? `, mesuré ${hour(y.t)}` : '') + (y.odd ? '. Mesure à vérifier' : '')
      : Math.abs(gap) <= 5 ? `✓ Réglé : ${fmt(x.dose)} g/t pour ${fmt(y.v)}` : `Mesuré ${fmt(x.dose)} g/t pour ${fmt(y.v)} : ${gap > 0 ? 'baissez' : 'augmentez'}`;
    return `<div class="prow"><div><b>${esc(r.name.trim() || 'Sans nom')}</b><small${done && Math.abs(gap) > 5 || y.odd ? ' class="warn"' : ''}>${say}</small></div><div><strong>${vol(volFor(y, to))} mL</strong><small>en ${fmt(s)} s</small></div></div>`; }).join('');
  const q = rows.length ? (ask ? pullRef(F, true) : p.pull) : null;
  $('pm').hidden = !rows.length;
  $('pm').textContent = (q ? `Concentré attendu au même mass pull (${fmt(q)} %) : ${fmt(q * to / 100)} t/h. ` : '') + (k > 1 ? 'À tonnage plus haut, le minerai reste moins longtemps en flottation : contrôlez l’ORP et la récupération.' : 'Contrôlez ensuite l’ORP et la récupération.');
  $('go').hidden = !ask || !rows.length; $('go').textContent = `Passer à ${fmt(to)} t/h`;
  $('pend').hidden = ask || !p;
}
function applyPlan() {
  const F = num(st.F), N = num(st.next); if (!pos(N) || !pos(F) || N === F) return;
  record(); // les mesures en attente appartiennent à l'ancien tonnage
  const keep = JSON.stringify(st), p = active(), from = p ? p.from : F, rows = refs(F, true), pull = pullRef(F, true);
  st.plan = { from, rows, pull, at: Date.now() };
  st.F = st.next.trim(); st.fAt = Date.now(); st.next = ''; st.C = ''; st.cAt = st.cDirty = 0;
  st.list.forEach(r => { r.ml = ''; r.at = r.dirty = 0; });
  const show = () => { for (const k of ['F', 'C', 'next']) $(k).value = st[k]; commit(); tick(); };
  show(); toast(`Consigne passée à ${fmt(N)} t/h`, () => { st = JSON.parse(keep); show(); });
}

// Prix repères : valeur moyenne des importations déclarées par la RDC en 2024, transport compris (CIF). Source : ONU Comtrade,
// codes 283010 (120 439 801 $ pour 102 769 852 kg) et 293090 (63 797 009 $ pour 25 225 408 kg). Ce ne sont pas les prix d'un contrat.
const REFS = { nash: { v: 1.17, of: 'sulfures de sodium, dont le NaSH' }, xan: { v: 2.53, of: 'produits organo-soufrés, dont les xanthates' } };
function refPrice(r) { const n = r.name.trim(); return isNash(n) ? REFS.nash : /^sibx$|xanth/i.test(n) ? REFS.xan : null; }
function refNote(r) { const p = refPrice(r);
  return (p ? `Repère : ${fmt(p.v)} $/kg, moyenne des importations de la RDC en 2024, transport compris (douanes, ${p.of}). Votre contrat peut être différent.` : 'Aucun prix public fiable pour ce produit. Prenez celui de la facture ou du service des achats.') + ' Le prix doit être celui du produit compté en g/L.'; }
// Coût des doses affichées, avec les prix saisis.
const priced = doses => { let sum = 0; for (const [n, v] of doses) { const p = num(st.list.find(r => r.name.trim() === n)?.price); if (!pos(p)) return null; sum += Calc.cost(v, p); } return sum; };
function drawCost() {
  const F = num(st.F), d = st.list.map(r => ({ n: r.name.trim() || 'Sans nom', v: compute(r).dose, p: num(r.price), ref: refPrice(r)?.v === num(r.price) })).filter(x => x.v > 0), ok = d.filter(x => pos(x.p)), no = d.filter(x => !pos(x.p));
  $('cost').hidden = !ok.length; if (!ok.length) return;
  const sum = ok.reduce((a, x) => a + Calc.cost(x.v, x.p), 0);
  $('cost').innerHTML = `<b>Coût des réactifs : ${fmt(sum)} $/t, soit ${fmt(sum * F)} $/h</b><small>${ok.map(x => `${esc(x.n)} ${fmt(Calc.cost(x.v, x.p))} $/t${x.ref ? ' (prix repère)' : ''}`).join(', ')}.${no.length ? ' Non compté, prix manquant : ' + no.map(x => esc(x.n)).join(', ') + '.' : ''}</small>`;
}

// Chronomètre d'un réactif : un ou plusieurs prélèvements, puis leur moyenne. Gardé si l'app est fermée en route.
const secs = ms => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
const short = x => String(Number(x.toPrecision(5))).replace('.', ',');
const chrCard = () => st.chr && [...$('list').children].find(a => a.dataset.id === String(st.chr.id));
function pooled() { const c = st.chr, rows = c.rows.map(x => ({ s: x.s, ml: num(x.ml) })); return rows.length && !c.start && rows.every(x => pos(x.ml)) ? Calc.pool(rows) : null; }
function drawChr() {
  if (st.chr?.start && Date.now() - st.chr.start > 6e5) st.chr.start = 0; // oublié : plus de 10 min
  for (const a of $('list').children) { const on = a === chrCard(), box = a.querySelector('.chr'); box.hidden = !on; a.querySelector('.tm').textContent = on ? 'Fermer' : 'Chronomètre'; if (!on) { box.innerHTML = ''; continue; }
    const c = st.chr;
    box.innerHTML = `<button class="btn go">${c.start ? 'Arrêter' : c.rows.length ? 'Encore un prélèvement' : 'Démarrer'}<span></span></button>`
      + c.rows.map((x, i) => `<div class="smp"><span>${i + 1}. ${short(x.s)} s</span><input inputmode="decimal" autocomplete="off" data-i="${i}" aria-label="Volume du prélèvement ${i + 1} en mL" placeholder="Volume (mL)"><button data-rm="${i}" aria-label="Retirer le prélèvement ${i + 1}">×</button></div>`).join('')
      + `<p class="note"></p><button class="btn use"></button>`;
    for (const el of box.querySelectorAll('input')) el.value = c.rows[el.dataset.i].ml;
    chrSum(); beat(); }
}
function chrSum() {
  const box = chrCard()?.querySelector('.chr'); if (!box) return;
  const p = pooled(), n = box.querySelector('.note'), use = box.querySelector('.use'), wide = p?.spread > 10;
  for (const el of box.querySelectorAll('input')) mark(el, num(el.value));
  n.className = 'note' + (wide ? ' bad' : '');
  n.textContent = wide ? `Écart de ${fmt(p.spread)} % entre les prélèvements. Refaites-en un ou retirez le mauvais.` : p?.n > 1 ? `Écart entre les prélèvements : ${fmt(p.spread)} %.` : st.chr.start ? '' : st.chr.rows.length ? 'Tapez le volume recueilli. Deux ou trois prélèvements donnent une dose plus sûre.' : 'Appuyez au début du prélèvement, puis à la fin.';
  use.hidden = !p; if (p) use.textContent = `Utiliser ${short(p.ml)} mL en ${short(p.s)} s` + (p.n > 1 ? ' (moyenne)' : '');
}
let frame;
function beat() { cancelAnimationFrame(frame); const el = chrCard()?.querySelector('.go span'); if (!el || !st.chr.start) return; el.textContent = ` ${secs(Date.now() - st.chr.start)} s`; frame = requestAnimationFrame(beat); }
function press() {
  const c = st.chr, t = Date.now(); if (!c) return;
  if (c.start) { const s = Math.round((t - c.start) / 10) / 100; if (s < .5) return; c.rows.push({ s, ml: '' }); c.start = 0; } else c.start = t;
  save(); drawChr(); if (!c.start) chrCard()?.querySelector(`[data-i="${c.rows.length - 1}"]`)?.focus();
}
function usePool() {
  const p = pooled(), r = st.list.find(r => r.id === st.chr.id); if (!p || !r) return;
  r.ml = short(p.ml); r.s = short(p.s); r.at = r.dirty = Date.now(); st.chr = null; commit();
  clearTimeout(wait); wait = setTimeout(() => record(), 3000);
}

// Anneau : part de chaque réactif dans le total des doses affichées.
// Anneau extérieur fin : répartition habituelle apprise, dès que tous les réactifs affichés sont connus.
let shares = '', brain = new Map(), tips = [], seen = '';
function study() {
  const F = num(st.F), now = Date.now(), key = [hist.length, hist.at(-1)?.i, F, new Date(now).getHours()].join();
  if (key === seen) return; seen = key; brain = new Map();
  for (const r of st.list) { const n = r.name.trim(), x = Learn.reagent(hist.filter(e => e.k === 'd' && e.n === n), pos(F) ? F : 0, now); if (x) brain.set(n, x); }
  tips = ['S', ...ALL].flatMap(m => Learn.best(labPoints(m)).map(t => ({ ...t, m })));
}

// Laboratoire : teneurs Cu et Co d'une tournée, récupération, et lien avec les doses.
const hh = t => String(new Date(t).getHours()).padStart(2, '0') + 'h00';
const METALS = ['Cu', 'Co'], GANGUE = ['Dol', 'CaO', 'MgO'], NAME = m => m === 'Dol' ? 'dolomite' : m, ALL = [...METALS, ...GANGUE];
// Sélectivité d'une tournée : récupération Cu moins la part de dolomite entraînée au concentré.
// Marqueur : le plus souvent analysé ; à égalité dolomite, puis MgO, puis CaO (la calcite apporte aussi du CaO).
// L'ORP est négatif à l'usine. Il est saisi et gardé sans signe (le clavier de l'iPhone n'a pas de « - »), et affiché avec.
// Plus de NaSH = ORP plus négatif = valeur sans signe plus grande.
const mv = v => '−' + fmt(v);
// Carreau du bas : ORP, lien avec le NaSH, dolomite à l'entrée.
const isNash = n => /^na(sh|hs)$/i.test(n.replace(/\s/g, '')), isDep = n => /dolomite/i.test(n) && /d[ée]pr/i.test(n);
let pairs = {};
function orpState() {
  if (pairs.of !== hist) { // relu seulement quand l'historique change, pas à chaque touche
    pairs = { of: hist, orp: new Map(), nash: new Map() };
    for (const e of hist) { if (e.k === 'm' && e.n === 'ORP') pairs.orp.set(e.h, e.v); if (e.k === 'd' && isNash(e.n)) pairs.nash.set(e.h, e.v); }
  }
  const [lo, hi] = band(), { orp, nash } = pairs, stale = Date.now() - st.oAt > 2 * 36e5;
  const r = st.list.find(x => isNash(x.name)), dose = r ? compute(r).dose : null, range = Calc.nashRange(orp, nash, lo, hi);
  const side = v => v < lo ? 'pas assez négatif' : v > hi ? 'trop négatif' : 'dans la consigne', O = num(st.ORP), ok = pos(O) && O <= 1000;
  const inside = range && dose > 0 && dose >= range.low * .98 && dose <= range.high * 1.02;
  const nashText = range ? `NaSH ${fmt(range.low)} à ${fmt(range.high)} g/t quand l’ORP était dans la consigne (${range.n} tournées)` + (dose > 0 ? `. Dose actuelle ${fmt(dose)} g/t\u00a0: ${inside ? 'dans cette plage' : 'hors de cette plage'}` : '') : '';
  return { lo, hi, stale, todo: !ok || stale ? '' : O < lo ? 'augmentez le NaSH' : O > hi ? 'baissez le NaSH' : '', O: ok ? O : null, side: ok ? side(O) : '', out: ok && (O < lo || O > hi), fresh: ok && !stale, nashText };
}
function sulf() {
  const s = orpState(), O = num(st.ORP), D = num(st.dol), F = num(st.F), w = s.hi - s.lo, u = document.querySelector('.scale u');
  mark($('ORP'), O > 1000 ? NaN : O); mark($('dol'), D > 100 ? NaN : D); mark($('lo'), num(st.lo)); mark($('hi'), num(st.hi) <= num(st.lo) ? NaN : num(st.hi));
  $('orpv').textContent = s.O === null ? '–' : mv(s.O); u.hidden = s.O === null;
  if (s.O !== null) u.style.left = Math.min(98, Math.max(2, (s.O - s.lo + w) / (3 * w) * 100)) + '%';
  $('orpn').className = 'note' + (s.out ? ' bad' : '');
  $('orpn').textContent = s.O === null ? `Consigne : ${mv(s.lo)} à ${mv(s.hi)} mV. La saisie de l’ORP est facultative.` : `ORP ${s.side} (consigne ${mv(s.lo)} à ${mv(s.hi)} mV)${st.oAt ? ', saisi ' + hour(st.oAt) : ''}.` + (s.stale ? ' Mesure de plus de 2 h : reprenez l’ORP avant de régler le NaSH.' : s.out ? ` ${s.todo[0].toUpperCase() + s.todo.slice(1)}.` : '');
  $('nashn').hidden = !s.nashText; $('nashn').textContent = s.nashText + '.';
  const ok = pos(D) && D <= 100, dep = st.list.find(r => isDep(r.name)), v = dep ? compute(dep).dose : null;
  $('doln').hidden = !ok || !pos(F);
  if (!$('doln').hidden) $('doln').textContent = `Dolomite à l’entrée : ${fmt(F * D / 100)} t/h.` + (v > 0 ? ` ${dep.name.trim()} : ${fmt(v / (D * 10))} g par kg de dolomite.` : '');
}
function orpLine() {
  const s = orpState();
  return s.fresh ? `ORP ${mv(s.O)} mV ${hour(st.oAt)}, ${s.side} (consigne ${mv(s.lo)} à ${mv(s.hi)} mV)${s.out ? ' : ' + s.todo : ''}` : `Consigne ORP : ${mv(s.lo)} à ${mv(s.hi)} mV` + (s.nashText ? `. ${s.nashText}` : '');
}
function selectivity() {
  const at = m => new Map(hist.filter(e => e.k === 'l' && e.m === m).map(e => [e.t, e])), cu = at('Cu');
  const [by, g] = ['Dol', 'MgO', 'CaO'].map(m => [m, at(m)]).reduce((x, y) => y[1].size > x[1].size ? y : x);
  return [...cu.values()].filter(e => g.has(e.t)).map(e => ({ ...e, by, g: g.get(e.t), v: e.v + g.get(e.t).v - 100 }));
}
function labPoints(m) {
  const doses = new Map();
  for (const e of hist) if (e.k === 'd') { const t = e.h; if (!doses.has(t)) doses.set(t, {}); doses.get(t)[e.n] = e.v; }
  return (m === 'S' ? selectivity() : hist.filter(e => e.k === 'l' && e.m === m)).filter(e => doses.has(e.t)).map(e => ({ t: e.t, e, g: e.g?.f, f: e.f, F: e.F, R: e.v, doses: doses.get(e.t) }));
}
const weighed = t => hist.filter(e => e.k === 'p' && e.h === t).at(-1);
function analyse(m) {
  if (GANGUE.includes(m)) return analyseGangue(m);
  const [f, c, r] = ['f', 'c', 'r'].map(k => num(st.lab[m + k])), t = Number(st.lab.t);
  if (f === null && c === null && r === null) return { empty: true };
  if ([f, c, r].some(v => v !== null && (!pos(v) || v > 100))) return { bad: 'les teneurs doivent être entre 0 et 100 %.' };
  if (f === null || c === null) return { bad: 'il manque la teneur ' + (f === null ? 'de l’alimentation.' : 'du concentré.') };
  if (c <= f) return { bad: 'le concentré doit être plus riche que l’alimentation.' };
  if (r !== null) return r >= f ? { bad: 'les rejets doivent être plus pauvres que l’alimentation.' } : { f, c, r, v: Calc.recovery(f, c, r) };
  const p = weighed(t);
  if (!p) return { bad: 'ajoutez la teneur des rejets, ou un mass pull pour cette heure.' };
  const v = Calc.recoveryByPull(f, c, p.v);
  return v > 100 ? { bad: 'la récupération dépasse 100 %. Vérifiez les teneurs et le mass pull.' } : { f, c, v };
}
function analyseGangue(m) {
  // La dolomite d'alimentation est reprise du carreau du bas si elle n'est pas ressaisie ici.
  const own = num(st.lab[m + 'f']), c = num(st.lab[m + 'c']), t = Number(st.lab.t), f = own === null && m === 'Dol' ? num(st.dol) : own;
  if (own === null && c === null) return { empty: true };
  if ([f, c].some(v => v !== null && (!pos(v) || v > 100))) return { bad: 'les teneurs doivent être entre 0 et 100 %.' };
  if (f === null || c === null) return { bad: 'il manque la teneur ' + (f === null ? 'de l’alimentation.' : 'du concentré.') };
  // Même base que la récupération Cu, sinon la sélectivité mélangerait deux bilans : teneurs Cu si les trois sont connues, sinon mass pull pesé.
  const p = weighed(t), cu = analyse('Cu');
  const q = cu.r ? cu : hist.find(e => e.k === 'l' && e.m === 'Cu' && e.t === t && e.r);
  const pull = q ? Calc.pullByGrades(q.f, q.c, q.r) : p ? p.v : null;
  if (pull === null) return { bad: 'il faut un mass pull pour cette heure, ou les trois teneurs Cu.' };
  const v = Calc.depression(f, c, pull);
  return v < 0 ? { bad: `le concentré contiendrait plus de ${NAME(m)} que l’alimentation. Vérifiez les teneurs et le mass pull.` } : { f, c, v, gangue: true };
}
let slots = null;
function lab() {
  const now = Date.now(), done = new Set(hist.filter(e => e.k === 'l').map(e => e.t));
  const ts = [...new Set(hist.filter(e => e.k !== 'l' && now - e.t < 7 * 864e5).map(e => e.h))].sort((a, b) => b - a), key = ts.map(t => t + (done.has(t) ? '+' : '')).join();
  if (key !== slots) { slots = key;
    $('LT').innerHTML = '<option value="">' + (ts.length ? 'À choisir' : 'Aucune mesure enregistrée') + '</option>' + ts.map(t => `<option value="${t}">${new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${hh(t)}${done.has(t) ? ' (analysé)' : ''}</option>`).join(''); }
  if (!ts.includes(Number(st.lab.t))) st.lab.t = '';
  $('LT').value = st.lab.t || '';
  let good = 0, bad = 0;
  for (const m of ALL) { const x = analyse(m), el = $(m + 'n'); el.hidden = x.empty; el.className = 'note' + (x.bad ? ' bad' : '');
    for (const k of ['f', 'c', 'r']) { if (!$(m + k)) continue; const v = num(st.lab[m + k]); $(m + k).setAttribute('aria-invalid', v !== null && (!pos(v) || v > 100)); }
    $('Dolf').placeholder = st.dol; el.textContent = x.bad ? `${NAME(m)} : ${x.bad}` : x.empty ? '' : x.gangue ? `Dépression ${NAME(m)} : ${fmt(x.v)} % resté dans les rejets` : `Récupération ${m} : ${fmt(x.v)} %` + (x.r === undefined ? ' (par le mass pull)' : ''); if (x.bad) bad++; else if (!x.empty) good++; }
  $('LS').disabled = !st.lab.t || !good || bad > 0;
  const cu = analyse('Cu'), by = ['Dol', 'MgO', 'CaO'].find(m => analyse(m).gangue);
  $('Sn').hidden = !(cu.v && by); if (!$('Sn').hidden) $('Sn').textContent = `Sélectivité Cu / ${NAME(by)} : ${fmt(cu.v + analyse(by).v - 100)} points`;
  const w = weighed(Number(st.lab.t)), g = cu.r ? Calc.pullByGrades(cu.f, cu.c, cu.r) : 0, odd = w && g && Math.abs(w.v - g) > .15 * Math.max(w.v, g);
  $('WN').hidden = !odd; $('WN').textContent = odd ? `Bilan à vérifier : mass pull pesé ${fmt(w.v)} %, mais ${fmt(g)} % d’après les teneurs Cu.` : '';
  const pts = labPoints('S'), b = pts.reduce((x, y) => !x || y.R > x.R ? y : x, null);
  $('BN').hidden = pts.length < 3;
  if (!$('BN').hidden) $('BN').lastElementChild.textContent = `${new Date(b.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${hh(b.t)} : récupération Cu ${fmt(b.e.v + 100 - b.e.g.v)} %, dépression ${NAME(b.e.by)} ${fmt(b.e.g.v)} %, à ${fmt(b.F)} t/h. Doses en g/t : `
    + Object.entries(b.doses).map(([k, v]) => `${k} ${fmt(v)}`).join(', ') + '.' + (priced(Object.entries(b.doses)) ? ` Coût : ${fmt(priced(Object.entries(b.doses)))} $/t.` : '');
  const n = done.size;
  $('LN').textContent = tips.length ? tips.slice(0, 3).map(tip).join('. ') + '. Lien observé, à confirmer par un essai.'
    : n < Learn.MINLAB ? `${n} analyses sur ${Learn.MINLAB} avant de chercher les meilleures doses.` : 'Pas encore de lien net entre les doses et la récupération.';
}
const tip = t => `${t.m === 'S' ? 'Meilleur compromis Cu / dolomite vu' : GANGUE.includes(t.m) ? `Meilleure dépression ${NAME(t.m)} vue` : `Meilleure récupération ${t.m} vue`} avec ${t.name} entre ${fmt(t.low)} et ${fmt(t.high)} g/t (+${fmt(Math.round(t.gain * 10) / 10)} points)`;
function saveLab() {
  const t = Number(st.lab.t), F = hist.filter(e => e.k !== 'l' && e.h === t).at(-1)?.F, before = hist, draft = st.lab; if (!F) return;
  const found = ALL.map(m => [m, analyse(m)]);
  for (const [m, x] of found) { if (x.empty || x.bad) continue;
    hist = hist.filter(e => !(e.k === 'l' && e.t === t && e.m === m)).concat({ i: ++uid, t, h: t, k: 'l', n: (x.gangue ? 'Dépression ' : 'Récupération ') + NAME(m), m, F, f: x.f, c: x.c, r: x.r, v: x.v }); }
  hist = [...hist].sort((a, b) => a.t - b.t);
  const show = d => { st.lab = d; save(); fillLab(); seen = ''; tick(); return saveHist(); };
  if (show({})) toast(`Analyse de ${hh(t)} enregistrée`, () => { hist = before; show(draft); });
}
const LABF = ['Cuf', 'Cuc', 'Cur', 'Cof', 'Coc', 'Cor', 'Dolf', 'Dolc', 'CaOf', 'CaOc', 'MgOf', 'MgOc'];
const fillLab = () => LABF.forEach(k => $(k).value = st.lab[k] || '');
function ring() {
  const d = st.list.map(r => ({ r, v: compute(r).dose })).filter(x => x.v > 0), sum = d.reduce((s, x) => s + x.v, 0);
  $('ring').hidden = st.calm || d.length < 2; if ($('ring').hidden) return;
  const arcs = (vals, R, w) => { const L = 2 * Math.PI * R, all = vals.reduce((s, x) => s + x, 0); let at = 0;
    return vals.map((v, i) => { const len = v / all * L, o = at; at += len;
      return `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${hue(d[i].r)}" stroke-width="${w}" stroke-dasharray="${Math.max(len - 2, 1)} ${L}" stroke-dashoffset="${-o}" transform="rotate(-90 50 50)"/>`; }).join(''); };
  const usual = d.map(x => brain.get(x.r.name.trim())?.expected), known = usual.every(pos), total = known ? usual.reduce((s, x) => s + x, 0) : 0;
  $('ring').innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + arcs(d.map(x => x.v), known ? 34 : 36, 15) + (known ? arcs(usual, 46, 4) : '')
    + `<text x="50" y="51" font-size="16">${fmt(sum >= 100 ? Math.round(sum) : sum)}</text><text x="50" y="64" font-size="12">g/t</text></svg>`;
  shares = d.map(({ r, v }, i) => `${r.name.trim() || 'Sans nom'} ${Math.round(v / sum * 100)} %` + (known ? ` (habituel ${Math.round(usual[i] / total * 100)} %)` : '')).join(', ');
  $('ring').setAttribute('aria-label', `Total ${fmt(sum)} g/t. ${shares}`);
}
// Heure et ligne défilante, recalculées sur le téléphone.
let said = null;
function tick() {
  $('clk').textContent = time(Date.now()); study(); ring(); lab(); sulf();
  const s = st.calm ? '' : [orpLine()].concat(Calc.insights(hist, st.list, Date.now(), fmt, time, brain, Learn.MIN), tips.length ? tip(tips[0]) : []).join('   •   ');
  $('tick').hidden = !s || !$('hist').hidden;
  if (s === said || $('tick').hidden) return;
  said = s; const t = $('tick').firstElementChild; t.textContent = s;
  t.style.animationDuration = Math.max(8, t.offsetWidth / 55) + 's';
}

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const grades = e => `Alim. ${fmt(e.f)} %, conc. ${fmt(e.c)} %` + (e.r === undefined ? ', par le mass pull' : `, rejets ${fmt(e.r)} %`);
const val = e => (e.u === 'mV' ? mv(e.v) : fmt(e.v)) + (e.k === 'd' ? ' g/t' : e.k === 'm' ? ' ' + e.u : ' %');
const time = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
let shown = 200;
function view(h) {
  document.querySelectorAll('.entry').forEach(x => x.hidden = h); $('hist').hidden = !h;
  $('nav').textContent = h ? 'Retour aux doses' : 'Historique';
  if (h) { shown = 200; drawHist(); } else update();
  tick();
  scrollTo(0, 0);
}
function picked() {
  const f = $('flt').value, n = Number($('per').value), d = new Date();
  const from = n ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - n + 1).getTime() : 0;
  return hist.filter(e => e.t >= from && (!f || e.k + e.n === f)).reverse();
}
function drawHist() {
  const f = $('flt').value, names = new Map(hist.map(e => [e.k + e.n, e.n]));
  $('flt').innerHTML = '<option value="">Tout</option>' + [...names].map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  $('flt').value = names.has(f) ? f : '';
  const all = picked(); let day = '', out = '';
  for (const e of all.slice(0, shown)) {
    const d = new Date(e.t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (d !== day) out += `<h2>${day = d}</h2>`;
    out += `<div class="row"><time>${time(e.t)}</time><div><b>${esc(e.n)}</b><small>${e.k === 'm' ? (e.lo ? `Consigne ${mv(e.lo)} à ${mv(e.hi)} mV` : 'À l’entrée') : e.k === 'l' ? grades(e) : e.k === 'p' ? `C ${fmt(e.C)} t/h` : `${fmt(e.ml)} mL en ${fmt(e.s)} s, ${fmt(e.c)} g/L`}, ${fmt(e.F)} t/h</small></div><strong>${val(e)}</strong><button data-i="${Number(e.i)}" aria-label="Supprimer ce calcul">×</button></div>`;
  }
  $('rows').innerHTML = out || (hist.length ? '<p class="card">Aucun calcul dans cette sélection.</p>' : '<p class="card">Aucun calcul pour le moment. Saisissez une mesure complète : elle apparaîtra ici toute seule.</p>');
  drawCurves(all); drawSaved();
  $('more').hidden = all.length <= shown; document.querySelectorAll('[data-x], #ask').forEach(b => b.disabled = !all.length);
}
// Courbes de la sélection : une petite courbe par grandeur, même échelle de temps.
let lines = [];
function drawCurves(all = picked()) {
  if (!$('curves').open) return;
  const by = new Map(); for (let i = all.length - 1; i >= 0; i--) { const e = all[i], k = e.k + e.n; if (!by.has(k)) by.set(k, []); by.get(k).push({ t: e.t, v: e.u === 'mV' ? -e.v : e.v, e }); }
  const rank = e => { const i = st.list.findIndex(r => r.name.trim() === e.n); return e.k === 'd' ? i < 0 ? 99 : i : { m: 100, p: 101, l: 102 }[e.k]; };
  lines = [...by.values()].filter(p => p.length > 1).sort((a, b) => rank(a[0].e) - rank(b[0].e));
  const from = Math.min(...lines.map(p => p[0].t)), to = Math.max(...lines.map(p => p.at(-1).t)), w = Math.max(240, $('cv').clientWidth), [lo, hi] = band(), day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + time(t);
  $('cv').innerHTML = !lines.length ? '<p class="note">Il faut au moins deux mesures du même type dans cette sélection.</p>'
    : `<p class="note">Du ${day(from)} au ${day(to)}. Touchez une courbe pour lire une valeur.${lines.some(p => p[0].e.u === 'mV') ? ' Bande grise : consigne ORP.' : ''}</p>` + lines.map((p, i) => { const e = p[0].e, r = st.list.find(r => e.k === 'd' && r.name.trim() === e.n);
      return `<div class="cvi" data-l="${i}"><div><b>${esc(e.n)}</b><span>${val(p.at(-1).e)}, ${day(p.at(-1).t)}</span></div>${Curves.svg(p, { w, from, to, color: r ? hue(r) : e.k === 'd' ? GREY : 'var(--ink)', band: e.u === 'mV' ? [-hi, -lo] : null, fmt: v => v < 0 ? mv(-v) : fmt(v) })}</div>`; }).join('');
  Object.assign(drawCurves, { from, to, w, day });
}
function point(ev) {
  const box = ev.target.closest('.cvi'); if (!box) return;
  const p = lines[box.dataset.l], { from, to, w, day } = drawCurves, [lo, hi] = band(), s = Curves.scale(p, w, 104, from, to, p[0].e.u === 'mV' ? [-hi, -lo] : null), X = ev.clientX - box.querySelector('svg').getBoundingClientRect().left;
  let best = p[0]; for (const x of p) if (Math.abs(s.x(x.t) - X) < Math.abs(s.x(best.t) - X)) best = x;
  const g = box.querySelector('.cur'), x = s.x(best.t); g.setAttribute('visibility', 'visible');
  g.firstChild.setAttribute('x1', x); g.firstChild.setAttribute('x2', x); g.lastChild.setAttribute('cx', x); g.lastChild.setAttribute('cy', s.y(best.v));
  box.querySelector('span').textContent = `${val(best.e)}, ${day(best.t)}`;
}

// Sauvegarde : un fichier avec tout l'historique et les réglages. La restauration ajoute ce qui manque, sans rien effacer.
function drawSaved() {
  const n = st.saved ? hist.filter(e => e.i > st.saved).length : hist.length;
  $('sv').textContent = `${st.saved ? `Dernière sauvegarde ${hour(st.saved)}` : 'Aucune sauvegarde pour le moment'}. ${n ? `${n} calcul${n > 1 ? 's' : ''} à sauvegarder.` : 'Tout est sauvegardé.'} Le téléphone garde les 10 000 derniers calculs.`;
  $('bk').disabled = !hist.length;
}
async function backup() {
  record(); const d = new Date(), p = x => String(x).padStart(2, '0'), at = ++uid > Date.now() ? uid : uid = Date.now();
  const f = new File([JSON.stringify({ app: 'doz-react', format: 1, at, state: { ...st, chr: null, plan: null, next: '' }, hist })], `doz-react-sauvegarde-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`, { type: 'application/json' });
  deliver([f], () => { st.saved = at; save(); drawSaved(); });
}
// N'accepte que des lignes complètes et chiffrées : un fichier abîmé ne doit pas entrer dans l'historique.
const NEED = { d: ['ml', 's', 'c', 'F', 'v'], p: ['C', 'F', 'v'], m: ['F', 'v'], l: ['f', 'c', 'F', 'v'] }, EXTRA = { m: ['lo', 'hi'], l: ['r'] };
function clean(e) {
  const fin = Number.isFinite; if (!e || !NEED[e.k] || typeof e.n !== 'string' || !e.n || !fin(e.t) || e.t <= 0 || e.t > Date.now() + DAY || !NEED[e.k].every(k => fin(e[k]) && e[k] >= 0)) return null;
  if (e.k === 'm' && !['mV', '%'].includes(e.u) || e.k === 'l' && !ALL.includes(e.m)) return null;
  const o = { i: fin(e.i) && e.i > 0 ? e.i : 0, t: e.t, k: e.k, n: e.n.slice(0, 80) };
  for (const k of [...NEED[e.k], ...EXTRA[e.k] || [], 'h']) if (fin(e[k])) o[k] = e[k];
  if (e.k === 'm') o.u = e.u; if (e.k === 'l') { o.m = e.m; o.h = e.t; }
  return o;
}
async function restore(file) {
  let o; try { o = file.size < 3e7 && JSON.parse(await file.text()); } catch {}
  if (!o || o.app !== 'doz-react' || !Array.isArray(o.hist)) return toast('Ce fichier n’est pas une sauvegarde Doz React.', null);
  record();
  const sign = e => e.k === 'l' ? 'l' + e.t + e.m : [e.k, e.t, e.n, e.v].join('|'), seenKeys = new Set(hist.map(sign)), ids = new Set(hist.map(e => e.i)), good = o.hist.map(clean), add = [];
  for (const e of good) { if (!e || seenKeys.has(sign(e))) continue; seenKeys.add(sign(e)); if (!e.i || ids.has(e.i)) { do uid++; while (ids.has(uid)); e.i = uid; } ids.add(e.i); add.push(e); }
  const bad = good.filter(e => !e).length, before = { hist, st: JSON.stringify(st) }, blank = !hist.length;
  const total = hist.length + add.length;
  hist = hist.concat(add).sort((a, b) => a.t - b.t); Calc.stamp(hist);
  // Réglages repris seulement sur une app encore vide ; sinon l'écran en cours est gardé.
  if (blank && Array.isArray(o.state?.list)) { const s = upgrade(o.state); st = { ...st, ...s, saved: Number(o.at) || 0, plan: null, chr: null, next: '', list: s.list.map(r => ({ ...reagent(''), ...r, id: Number(r.id) || ++uid, name: String(r.name ?? '') })) }; if (!st.lab || typeof st.lab !== 'object') st.lab = {}; }
  const show = () => { seen = ''; fillAll(); commit(); drawHist(); tick(); };
  if (!saveHist()) { hist = before.hist; st = JSON.parse(before.st); saveHist(); show(); return toast('Mémoire pleine : restauration annulée', null); }
  show();
  toast(`${add.length} calcul${add.length > 1 ? 's' : ''} ajouté${add.length > 1 ? 's' : ''}` + (good.length - bad - add.length ? `, ${good.length - bad - add.length} déjà présents` : '') + (bad ? `, ${bad} illisibles ignorés` : '') + (total > MAX ? '. Seuls les 10 000 plus récents sont gardés' : ''), add.length || blank ? () => { hist = before.hist; st = JSON.parse(before.st); saveHist(); show(); } : null);
}
const label = id => $(id).selectedOptions[0].textContent;
async function exportAs(kind) {
  const rows = picked().reverse(), d = new Date(), p = x => String(x).padStart(2, '0');
  const info = `Calculs : ${label('flt')}. Période : ${label('per')}. Exporté le ${d.toLocaleDateString('fr-FR')} à ${time(d)}.`;
  const base = `doz-react-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  let files;
  try {
    if (kind === 'pdf') files = [new File([Export.pdf(rows, info)], base + '.pdf', { type: 'application/pdf' })];
    else if (kind === 'xlsx') files = [new File([Export.xlsx(rows)], base + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })];
    else {
      // Une tournée = une heure ronde ; on garde la dernière valeur de chaque réactif.
      const keep = new Map(), groups = new Map(), feed = new Map(rows.filter(e => e.k === 'd' || e.k === 'p').map(e => [e.h, e.F]));
      for (const e of rows) if (e.n !== 'Dolomite alimentation') keep.set(e.h + e.k + e.n, e);
      const rank = e => { const i = st.list.findIndex(r => r.name.trim() === e.n); return e.k === 'm' ? 5e5 : e.k === 'l' ? 2e6 : e.k === 'p' ? 1e6 : i < 0 ? 1e5 : i; };
      for (const e of keep.values()) { const t = e.h, F = e.k === 'd' || e.k === 'p' ? e.F : feed.get(t) ?? e.F, id = t + '|' + F; if (!groups.has(id)) groups.set(id, { t, F, rows: [] }); groups.get(id).rows.push(e); }
      const imgs = await Export.png([...groups.values()].sort((a, b) => a.t - b.t).map(g => ({ ...g, rows: g.rows.sort((a, b) => rank(a) - rank(b)) })));
      if (!imgs) return toast(`Trop de calculs pour des images (${Export.MAXIMG} pages au plus). Réduisez la période ou choisissez PDF.`, null);
      files = imgs.map((b, i) => new File([b], base + (imgs.length > 1 ? `-${i + 1}` : '') + '.png', { type: 'image/png' }));
    }
  } catch { return toast('Le fichier n’a pas pu être créé. Réduisez la période et réessayez.', null); }
  deliver(files);
}
// Résumé chiffré à partager avec une IA en ligne, seulement quand la personne le demande. Aucun nom d'usine.
function brief() {
  const [lo, hi] = band(), by = new Map();
  for (const e of picked().reverse()) { if (!by.has(e.h)) by.set(e.h, new Map()); by.get(e.h).set(e.n, e); by.get(e.h).F = e.F; }
  const rows = [...by].sort((a, b) => a[0] - b[0]).slice(-60).map(([t, m]) => `${new Date(t).toLocaleDateString('fr-FR')} ${hh(t)} | ${fmt(m.F)} t/h | ` + [...m.values()].map(e => `${e.n} ${val(e)}` + (e.k === 'l' ? ` (${grades(e)})` : '')).join(' ; '));
  return `Tu es expert en flottation de minerais oxydés de cuivre et cobalt à gangue dolomitique, avec sulfuration au NaSH. Consigne ORP : ${mv(lo)} à ${mv(hi)} mV ; ajouter du NaSH rend l'ORP plus négatif.
Voici mes relevés par tournée (doses en g/t). Analyse-les pas à pas : 1) valeurs suspectes ou incohérentes, 2) liens entre doses, ORP, dépression de la dolomite et récupération Cu/Co, 3) réglages à essayer, avec un plan d'essai simple. Cherche sur le web des publications sérieuses et donne leurs liens. Sépare les faits mesurés des hypothèses et dis quelles données manquent.

${rows.join('\n')}`;
}
async function ask() {
  const text = brief();
  if (navigator.share && !framed) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Résumé copié. Collez-le dans votre IA.', null); } catch { toast('Le partage n’est pas possible ici.', null); }
}
async function deliver(files, done = () => {}) {
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); done(); } catch (e) {
      // iOS refuse le partage si la préparation a été trop longue : il faut un nouveau toucher.
      if (e.name !== 'AbortError') toast('Fichier prêt', () => deliver(files, done), 'Partager'); }
    return;
  }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
  done();
}

let back, timer;
// back : fonction qui annule l'action, ou null s'il n'y a rien à annuler
function toast(msg, before, action = 'Annuler', ms = 8000) { back = before; $('undo').hidden = !before; $('undo').textContent = action; $('toast').firstElementChild.textContent = msg; $('toast').hidden = false;
  clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, ms); }
const undoList = () => { const s = JSON.stringify(st.list); return () => { st.list = JSON.parse(s); commit(); }; };
const commit = () => { save(); draw(); };

$('list').addEventListener('input', e => { const k = e.target.dataset.k, i = e.target.dataset.i;
  if (i && st.chr) { st.chr.rows[i].ml = e.target.value; save(); chrSum(); }
  if (!k) return;
  const r = find(e.target); r[k] = e.target.value;
  if (k === 'ml' || k === 's') r.at = Date.now();
  if (k === 'ml' || k === 's' || k === 'c') r.dirty = Date.now();
  save(); update(); });
// Le chronomètre réagit dès que le doigt touche l'écran ; « click » ne sert qu'au clavier et à VoiceOver.
let touched = 0;
$('list').addEventListener('pointerdown', e => { if (e.button || !e.target.closest('.go')) return; e.preventDefault(); touched = Date.now(); press(); });
$('list').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.matches('.go')) { if (Date.now() - touched > 1000) press(); return; }
  if (b.matches('.tm')) { const id = find(b).id; st.chr = st.chr?.id === id ? null : { id, start: 0, rows: [] }; save(); return drawChr(); }
  if (b.dataset.rm) { st.chr.rows.splice(b.dataset.rm, 1); save(); return drawChr(); }
  if (b.matches('.use')) return usePool();
  if (b.matches('.ref')) { const r = find(b), el = b.closest('article').querySelector('[data-k=price]'); el.value = r.price = String(refPrice(r).v).replace('.', ','); save(); return update(); }
  if (!b.matches('.del')) return;
  record(); const r = find(b), undo = undoList(); st.list = st.list.filter(x => x !== r); commit(); toast(`${r.name || 'Réactif'} supprimé`, undo); });
document.addEventListener('focusin', e => { if (e.target.inputMode === 'decimal') setTimeout(() => e.target.select?.(), 0); });
$('F').oninput = e => { st.F = e.target.value; st.fAt = Date.now(); save(); update(); };
$('next').oninput = e => { st.next = e.target.value; save(); drawPlan(); };
$('go').onclick = applyPlan;
$('pend').onclick = () => { const p = st.plan; st.plan = null; save(); update(); $('plan').open = false; toast('Changement de tonnage terminé', () => { st.plan = p; save(); update(); $('plan').open = true; }); };
$('ok').onclick = () => { st.fAt = Date.now(); save(); update(); };
$('C').oninput = e => { st.C = e.target.value; st.cAt = st.cDirty = Date.now(); save(); update(); };
for (const k of ['ORP', 'dol', 'lo', 'hi']) { $(k).inputMode = 'decimal'; $(k).autocomplete = 'off'; $(k).value = st[k]; $(k).oninput = e => { st[k] = e.target.value.replace(/^\s*[-−–]/, '');
  if (k === 'ORP') st.oAt = st.oDirty = Date.now(); if (k === 'dol') st.dDirty = Date.now(); save(); update(); }; }
for (const k of LABF) { $(k).inputMode = 'decimal'; $(k).autocomplete = 'off'; $(k).oninput = e => { st.lab[k] = e.target.value; save(); lab(); }; }
$('LT').onchange = e => { st.lab.t = e.target.value;
  // Heure déjà analysée : reprendre ses teneurs pour les corriger.
  const old = hist.filter(x => x.k === 'l' && x.t === Number(e.target.value)), txt = v => v === undefined ? '' : String(v).replace('.', ',');
  if (old.length && LABF.every(k => !st.lab[k])) { for (const x of old) for (const k of ['f', 'c', 'r']) st.lab[x.m + k] = txt(x[k]); fillLab(); }
  save(); lab(); };
$('LS').onclick = saveLab;
$('add').onclick = () => { const r = reagent(''); st.list.push(r); commit(); $('name' + r.id).focus(); };
$('clr').onclick = () => { record(); const b = undoList(); st.list.forEach(r => { r.ml = ''; r.at = r.dirty = 0; }); commit(); scrollTo(0, 0); toast('Volumes effacés', b); };
$('undo').onclick = () => { $('toast').hidden = true; back?.(); };
// Un calcul est enregistré 3 s après la fin de la saisie, ou dès qu'on passe à un autre réactif.
let wait;
document.addEventListener('focusin', e => { if (e.target.inputMode !== 'decimal') return;
  clearTimeout(wait); const a = e.target.closest('article');
  if (a) record(Number(a.dataset.id)); else if (['C', 'ORP', 'dol'].includes(e.target.id)) record(e.target.id); });
document.addEventListener('focusout', () => { clearTimeout(wait); wait = setTimeout(() => record(), 3000); });
// Tonnage modifié : les mesures de moins de 10 min donnent un nouveau calcul.
let F0 = null; $('F').addEventListener('focus', () => F0 = num(st.F));
$('F').onchange = () => { const now = Date.now(), recent = t => now - t < 6e5, N = num(st.F), p = st.plan;
  // Consigne changée directement en haut : garder les doses enregistrées à l'ancien tonnage comme référence.
  if (pos(F0) && pos(N) && N !== F0 && N / F0 <= 2 && N / F0 >= .5 && !(p && now - p.at < DAY && N === p.from)) {
    const live = p && now - p.at < DAY && F0 !== p.from, rows = refs(F0, false), pull = live ? p.pull : pullRef(F0, false);
    if (rows.length) { st.plan = { from: live ? p.from : F0, rows, pull, at: now }; $('plan').open = true; } }
  F0 = N;
  st.list.forEach(r => { if (recent(r.at)) r.dirty = r.dirty || now; }); if (recent(st.cAt)) st.cDirty = st.cDirty || now; save(); update(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) record(); else { update(); tick(); } });
addEventListener('pagehide', () => record());

setInterval(() => { if (!document.hidden && $('clk').textContent !== time(Date.now())) tick(); }, 1000);
$('tick').onclick = () => $('tick').classList.toggle('stop');
$('ring').onclick = () => toast(shares, null);
const calm = () => $('calm').textContent = st.calm ? 'Afficher la ligne défilante et le graphique' : 'Masquer la ligne défilante et le graphique';
$('calm').onclick = () => { st.calm = !st.calm; said = null; save(); calm(); update(); tick(); };
$('nav').onclick = () => { record(); view($('hist').hidden); };
$('flt').onchange = $('per').onchange = () => { shown = 200; drawHist(); };
$('more').onclick = () => { shown += 200; drawHist(); };
$('ask').onclick = ask;
$('curves').ontoggle = () => drawCurves();
$('cv').onpointerdown = $('cv').onpointermove = point;
$('bk').onclick = backup; $('rs').onclick = () => $('rf').click();
$('rf').onchange = async e => { const f = e.target.files[0]; if (f) await restore(f); e.target.value = ''; };
$('exp').onclick = e => { if (e.target.dataset.x) exportAs(e.target.dataset.x); };
$('rows').onclick = e => { const i = Number(e.target.dataset.i); if (!i) return;
  const x = hist.find(h => h.i === i); hist = hist.filter(h => h !== x); saveHist(); drawHist(); seen = '';
  toast('Calcul supprimé', () => { hist = hist.concat(x).sort((a, b) => a.t - b.t); saveHist(); drawHist(); }); };

function fillAll() { for (const k of ['F', 'C', 'next', 'ORP', 'dol', 'lo', 'hi']) $(k).value = st[k]; fillLab(); }
fillAll(); $('plan').open = !!active();
save(); draw(); record(); calm(); tick();

const framed = self !== top; $('exp').hidden = $('bkp').hidden = framed;
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('inst').hidden = framed || standalone || !/iPhone|iPad/.test(navigator.userAgent);
if (!framed) { const sw = navigator.serviceWorker, had = sw?.controller;
  sw?.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  sw?.addEventListener('controllerchange', () => { if (had) toast('Nouvelle version prête', () => location.reload(), 'Ouvrir', 6e5); }); navigator.storage?.persist?.().catch(() => {}); }
}
