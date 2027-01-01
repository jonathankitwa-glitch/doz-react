{
const $ = id => document.getElementById(id), KEY = 'dozreact.v1', { num } = Calc;
const fmt = x => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: x < 10 ? 2 : x < 1000 ? 1 : 0 }).format(x);
const hour = t => { const d = new Date(t), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `à ${h}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${h}`; };
let uid = Date.now();
const reagent = name => ({ id: ++uid, name, ml: '', s: '', c: '', target: '', at: 0 });
let st = { v: 2, F: '', fAt: 0, C: '',
  list: ['NaSH', 'Xanthate', 'Rinkalore', 'Silicate de sodium', 'Moussant'].map(reagent) };
// Données de la première version d'essai : tout ramener en g/L et en t/h.
function upgrade(o) {
  if (o.v === 2) return o;
  const txt = x => x > 0 ? String(+x.toFixed(4)).replace('.', ',') : '';
  if (!o.fAt) o.F = '';
  if (num(o.H) !== 1) o.C = txt(num(o.C) / num(o.H));
  for (const r of o.list) {
    if (r.unit === 'mv') r.c = txt(num(r.c) * 10);
    if (r.unit === 'mm') r.c = txt(num(r.c) * 10 * num(r.d));
    delete r.unit; delete r.d;
  }
  delete o.H; delete o.tab; o.v = 2;
  return o;
}
try { const o = JSON.parse(localStorage.getItem(KEY));
  if (o && Array.isArray(o.list)) st = { ...st, ...upgrade(o), list: o.list.map(r => ({ ...reagent(''), ...r })) }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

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
function draw() {
  $('list').innerHTML = st.list.map(r => `<article class="card" data-id="${Number(r.id)}">
    <div class="head"><input class="name" id="name${Number(r.id)}" data-k="name" aria-label="Nom du réactif" autocomplete="off" placeholder="Nom du réactif">
      <div class="out" aria-live="polite"><div class="dose"><span class="v"></span> <small>g/t</small></div></div></div>
    <div class="grid">${field(r, 'ml', 'Volume (mL)')}${field(r, 's', 'Temps (s)')}${field(r, 'c', 'Conc. (g/L)')}</div>
    <p class="note"></p>
    <details><summary>Dose visée, suppression</summary>${field(r, 'target', 'Dose visée (g/t)')}<p class="note goal"></p><button class="btn del">Supprimer ce réactif</button></details>
  </article>`).join('');
  for (const el of $('list').querySelectorAll('[data-k]')) el.value = find(el)[el.dataset.k];
  update();
}
const find = el => st.list.find(r => r.id === Number(el.closest('article').dataset.id));

function update() {
  const F = num(st.F); mark($('F'), F);
  const old = Date.now() - st.fAt > 2 * 36e5;
  $('ok').hidden = !old || !pos(F);
  $('askT').textContent = !pos(F) ? 'Saisissez le tonnage alimenté.' : old ? `Toujours ${fmt(F)} t/h ?` : `Tonnage confirmé ${hour(st.fAt)}`;
  for (const a of $('list').children) {
    const r = find(a), x = compute(r), n = a.querySelector('.note');
    for (const k of ['s', 'c', 'target']) mark(a.querySelector(`[data-k=${k}]`), num(r[k]));
    a.querySelector('[data-k=ml]').setAttribute('aria-invalid', Number.isNaN(num(r.ml)));
    a.querySelector('.v').textContent = x.dose === null ? '–' : fmt(x.dose);
    n.className = 'note' + (x.bad ? ' bad' : '');
    n.textContent = x.bad ? 'Vérifiez la valeur en rouge : il faut un nombre supérieur à 0.' : (x.miss.length ? 'Il manque : ' + x.miss.join(', ') : `Débit ${fmt(x.flow)} L/h` + (r.at ? `, mesuré ${hour(r.at)}` : ''));
    a.querySelector('.goal').textContent = x.goal === null ? 'Indique le volume à recueillir pour atteindre cette dose.' : `Réglez à ${fmt(x.goal)} mL en ${fmt(num(r.s))} s.`;
  }
  const C = num(st.C), ok = pos(C) && pos(F), p = ok ? Calc.pull(C, F) : null, over = p > 100, n = $('mpn');
  mark($('C'), C);
  $('mp').textContent = ok && !over ? fmt(p) + ' %' : '– %';
  n.className = 'note' + (over ? ' bad' : '');
  n.textContent = over ? 'Le concentré dépasse l’alimentation. Vérifiez C et le tonnage.' : '';
  n.hidden = !over;
}

let back, timer;
function toast(msg, before) { back = before; $('toast').firstElementChild.textContent = msg; $('toast').hidden = false;
  clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 8000); }
const commit = () => { save(); draw(); };

$('list').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return;
  const r = find(e.target); r[k] = e.target.value;
  if (k === 'ml' || k === 's') r.at = Date.now();
  save(); update(); });
$('list').addEventListener('click', e => { if (!e.target.matches('.del')) return;
  const r = find(e.target), b = JSON.stringify(st.list); st.list = st.list.filter(x => x !== r); commit(); toast(`${r.name || 'Réactif'} supprimé`, b); });
document.addEventListener('focusin', e => { if (e.target.inputMode === 'decimal') setTimeout(() => e.target.select?.(), 0); });
$('F').oninput = e => { st.F = e.target.value; st.fAt = Date.now(); save(); update(); };
$('ok').onclick = () => { st.fAt = Date.now(); save(); update(); };
$('C').oninput = e => { st.C = e.target.value; save(); update(); };
$('add').onclick = () => { const r = reagent(''); st.list.push(r); commit(); $('name' + r.id).focus(); };
$('clr').onclick = () => { const b = JSON.stringify(st.list); st.list.forEach(r => { r.ml = ''; r.at = 0; }); commit(); scrollTo(0, 0); toast('Volumes effacés', b); };
$('undo').onclick = () => { st.list = JSON.parse(back); commit(); $('toast').hidden = true; };
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });

for (const k of ['F', 'C']) $(k).value = st[k];
save(); draw();

const framed = self !== top, standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('inst').hidden = framed || standalone || !/iPhone|iPad/.test(navigator.userAgent);
if (!framed) { navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); }
}
