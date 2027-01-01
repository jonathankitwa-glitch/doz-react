// Calculs purs, sans interface.
const Calc = {
  // "1 250,5" -> 1250.5 ; vide -> null ; illisible -> NaN
  num(s) {
    s = String(s ?? '').replace(/\s/g, '').replace(',', '.');
    if (s === '') return null;
    return /^(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  },
  // mL/s × 3,6 = L/h ; L/h × g/L ÷ t/h = g/t
  dose(ml, s, gl, F) { return ml / s * 3.6 * gl / F; },
  // Volume à recueillir en s secondes pour obtenir la dose visée
  volume(target, s, gl, F) { return target * F * s / (3.6 * gl); },
  // Plusieurs prélèvements : volume total ÷ temps total, donné par la moyenne des volumes et la moyenne des temps.
  // spread : écart (%) entre le débit le plus fort et le plus faible.
  pool(rows) {
    const n = rows.length, ml = rows.reduce((a, x) => a + x.ml, 0) / n, s = rows.reduce((a, x) => a + x.s, 0) / n, q = rows.map(x => x.ml / x.s);
    return { n, ml, s, spread: (Math.max(...q) - Math.min(...q)) / (ml / s) * 100 };
  },
  // Coût par tonne traitée : dose en g/t, prix par kg.
  cost(dose, price) { return dose / 1000 * price; },
  // C et F en t/h
  pull(C, F) { return C / F * 100; },

  // Récupération (%) par la formule des deux produits : teneurs alimentation f, concentré c, rejets r.
  recovery(f, c, r) { return c * (f - r) / (f * (c - r)) * 100; },
  // Sans teneur des rejets : par le mass pull (%).
  recoveryByPull(f, c, pull) { return pull * c / f; },

  // Mass pull (%) déduit des teneurs, quand le concentré n'a pas été pesé.
  pullByGrades(f, c, r) { return (f - r) / (c - r) * 100; },
  // Dépression (%) : part de CaO ou MgO de l'alimentation restée dans les rejets.
  depression(f, c, pull) { return 100 - pull * c / f; },

  // Plage de NaSH vue quand l'ORP était dans la consigne (au moins 5 tournées). orp et nash : Map heure -> valeur.
  nashRange(orp, nash, lo, hi) {
    const d = [...orp].filter(([t, v]) => v >= lo && v <= hi && nash.has(t)).map(([t]) => nash.get(t));
    return d.length < 5 ? null : { low: Math.min(...d), high: Math.max(...d), n: d.length };
  },

  // Regroupe les calculs en tournées : une pause de plus de 30 min, ou 45 min écoulées, en ouvre une autre.
  // Inscrit dans chaque calcul (e.h) l'heure ronde la plus proche du début de sa tournée. Une heure déjà inscrite ne change
  // plus : supprimer une ligne ne déplace donc pas les autres, ni les analyses du labo qui y sont rattachées.
  stamp(hist) {
    let start = -Infinity, last = -Infinity, hour = 0, added = 0;
    for (const e of hist) {
      if (e.k === 'l') { e.h = e.t; continue; }
      const fresh = e.t - last > 30 * 6e4 || e.t - start >= 45 * 6e4;
      if (fresh || (e.h && e.h !== hour)) { start = e.t; const d = new Date(e.t + 30 * 6e4); d.setMinutes(0, 0, 0); hour = e.h || d.getTime(); }
      last = e.t; if (!e.h) { e.h = hour; added++; }
    }
    return added;
  },

  // Constats tirés de l'historique, les plus importants d'abord. Uniquement des faits calculés.
  insights(hist, list, now, fmt, clock, learned = new Map(), min = 0) {
    const H = 36e5, week = hist.filter(e => now - e.t < 168 * H), out = [], latest = [], next = [];
    const mean = a => a.reduce((s, e) => s + e.v, 0) / a.length, gap = (v, ref) => Math.round((v - ref) / ref * 100);
    const side = g => `${Math.abs(g)} % ${g > 0 ? 'au-dessus' : 'au-dessous'}`;
    for (const r of list) {
      const a = week.filter(e => e.k === 'd' && e.n === r.name.trim()), e = a.pop(), prev = a.at(-1), goal = Calc.num(r.target);
      if (!e || now - e.t > 24 * H) continue;
      latest.push(e);
      const L = learned.get(e.n); if (L && !L.odd) next.push(`${e.n} ${fmt(L.next)} ± ${fmt(L.margin)} g/t`);
      const g = goal > 0 ? gap(e.v, goal) : 0, m = a.length >= 5 ? gap(e.v, mean(a)) : 0, c = prev && e.t - prev.t < 24 * H ? gap(e.v, prev.v) : 0;
      if (Math.abs(g) >= 10) out.push([3, `${e.n} : ${fmt(e.v)} g/t, ${side(g)} de la dose visée (${fmt(goal)} g/t)`]);
      else if (L) { if (L.odd) out.push([2, `${e.n} : ${fmt(e.v)} g/t, valeur inhabituelle (d’habitude ${fmt(L.low)} à ${fmt(L.high)} g/t)`]); }
      else if (Math.abs(m) >= 15) out.push([2, `${e.n} : ${fmt(e.v)} g/t, ${side(m)} de sa moyenne sur 7 jours (${fmt(mean(a))} g/t)`]);
      else if (Math.abs(c) >= 5) out.push([1, `${e.n} en ${c > 0 ? 'hausse' : 'baisse'} de ${Math.abs(c)} % depuis la mesure de ${clock(prev.t)}`]);
    }
    if (next.length) out.push([1.5, 'Prochaine mesure prévue : ' + next.slice(0, 3).join(', ')]);
    else if (min && latest.length) {
      const [n, k] = latest.map(e => [e.n, hist.filter(x => x.k === 'd' && x.n === e.n).length]).sort((a, b) => b[1] - a[1])[0];
      if (k < min) out.push([.5, `Apprentissage en cours : ${n}, mesure ${k} sur ${min}`]); }
    const p = week.filter(e => e.k === 'p'), q = p.pop();
    if (q && now - q.t < 24 * H && p.length >= 3) out.push([1, `Mass pull : ${fmt(q.v)} %, moyenne sur 7 jours ${fmt(mean(p))} %`]);
    const top = latest.sort((a, b) => b.v * b.F - a.v * a.F)[0];
    if (top) { const kg = top.v * top.F / 1000; out.push([0, `${top.n} : ${fmt(kg)} kg/h au dernier débit, soit ${fmt(kg * 24 / 1000)} t en 24 h`]); }
    for (const m of ['Dol', 'CaO', 'MgO']) {
      const a = hist.filter(e => e.k === 'l' && e.m === m).slice(-11), e = a.pop(); if (!e || a.length < 3 || now - e.t > 48 * H) continue;
      const u = mean(a.map(x => ({ v: x.c }))), g = gap(e.c, u);
      if (Math.abs(g) >= 15) out.push([2, `${m === 'Dol' ? 'Dolomite' : m} dans le concentré : ${fmt(e.c)} %, ${side(g)} de la moyenne des dernières analyses (${fmt(u)} %)`]);
    }
    const z = hist.filter(e => e.k !== 'l').at(-1);
    if (z && now - z.t > 2 * H) out.push([2, now - z.t < 48 * H ? `Dernière mesure il y a ${Math.floor((now - z.t) / H)} h` : `Dernière mesure il y a ${Math.floor((now - z.t) / H / 24)} jours`]);
    return out.sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]);
  }
};
if (typeof module !== 'undefined') module.exports = Calc;
