// Apprentissage sur le téléphone : apprend la dose habituelle de chaque réactif à partir de l'historique.
// Trois prédicteurs sont comparés sur les mesures passées (chacun ne voyant que ce qui précède) ; le meilleur est gardé.
const Learn = (() => {
  const MIN = 12, KEEP = 150, TEST = 40;
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  // Ce que le modèle voit : dernière dose, moyenne récente, tonnage, heure de la journée.
  const see = (past, F, t) => { const h = new Date(t), a = (h.getHours() + h.getMinutes() / 60) / 12 * Math.PI, v = past.slice(-5).map(e => e.v);
    return [v.at(-1), mean(v), 1e4 / F, Math.sin(a), Math.cos(a)]; };

  // Régression linéaire régularisée (ridge) sur variables centrées et réduites.
  function ridge(X, y, x) {
    const p = x.length, my = mean(y), mu = x.map((_, j) => mean(X.map(r => r[j])));
    const sd = mu.map((m, j) => Math.sqrt(mean(X.map(r => (r[j] - m) ** 2))) || Infinity);
    const Z = X.map(r => r.map((v, j) => (v - mu[j]) / sd[j])), A = mu.map((_, i) => [...mu.map((_, j) => Z.reduce((s, r) => s + r[i] * r[j], 0) + (i === j ? 2 : 0)), Z.reduce((s, r, k) => s + r[i] * (y[k] - my), 0)]);
    for (let i = 0; i < p; i++) for (let k = i + 1; k < p; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j <= p; j++) A[k][j] -= f * A[i][j]; }
    const w = Array(p).fill(0);
    for (let i = p - 1; i >= 0; i--) w[i] = (A[i][p] - w.reduce((s, v, j) => j > i ? s + A[i][j] * v : s, 0)) / A[i][i];
    return my + w.reduce((s, v, j) => s + v * (x[j] - mu[j]) / sd[j], 0);
  }
  const MODELS = {
    last: past => past.at(-1).v,
    habit: past => median(past.slice(-15).map(e => e.v)),
    ridge: (past, F, t) => {
      if (past.length < 10) return median(past.map(e => e.v));
      const X = [], y = []; for (let i = 3; i < past.length; i++) { X.push(see(past.slice(Math.max(0, i - 5), i), past[i].F, past[i].t)); y.push(past[i].v); }
      const v = past.map(e => e.v); // jamais hors de ce qui a déjà été vu
      return Math.min(Math.max(ridge(X, y, see(past, F, t)), Math.min(...v)), Math.max(...v));
    }
  };

  // Rend null tant qu'il n'y a pas assez de mesures.
  function reagent(all, F, now) {
    const a = all.slice(-KEEP), cur = a.at(-1), past = a.slice(0, -1);
    if (a.length < MIN) return null;
    const from = Math.max(5, past.length - TEST), score = {};
    for (const k in MODELS) { const err = []; for (let i = from; i < past.length; i++) err.push(Math.abs(past[i].v - MODELS[k](past.slice(0, i), past[i].F, past[i].t))); score[k] = { mae: mean(err), mid: median(err) }; }
    const best = Object.keys(MODELS).sort((x, y) => score[x].mae - score[y].mae)[0], f = MODELS[best];
    const expected = f(past, cur.F, cur.t), spread = Math.max(1.4826 * score[best].mid, .02 * Math.abs(expected));
    const off = cur.v - expected;
    return { model: best, mae: score[best].mae, expected, low: Math.max(0, expected - 2 * spread), high: expected + 2 * spread,
      odd: Math.abs(off) > 3.5 * spread && Math.abs(off) > .1 * expected, next: f(a, F || cur.F, now), margin: 2 * spread };
  }

  // Quelle plage de dose va avec les meilleures récupérations ?
  // points : [{ f, F, R, doses: { nom: g/t } }]. La récupération est d'abord corrigée de la teneur d'alimentation et du tonnage,
  // puis les mesures sont coupées en trois groupes de dose. Un groupe n'est retenu que si l'écart est net.
  const MINLAB = 24, SURE = 3.6;
  function best(points) {
    const out = [], names = new Set(points.flatMap(p => Object.keys(p.doses)));
    for (const name of names) {
      const a = points.filter(p => p.doses[name] > 0).slice(-KEEP); if (a.length < MINLAB) continue;
      const X = a.map(p => p.g === undefined ? [p.f, p.F] : [p.f, p.F, p.g]), y = a.map(p => p.R), b = a.map((p, i) => ({ d: p.doses[name], e: y[i] - ridge(X, y, X[i]) })).sort((p, q) => p.d - q.d);
      const k = Math.floor(b.length / 3), cuts = [[0, k], [k, b.length - k], [b.length - k, b.length]];
      let top = null;
      for (const [i, j] of cuts) {
        if (b[i].d === b[j - 1]?.d && b[0].d === b.at(-1).d) continue; // dose jamais changée : rien à apprendre
        const g = b.slice(i, j).map(z => z.e), r = [...b.slice(0, i), ...b.slice(j)].map(z => z.e), mg = mean(g), mr = mean(r);
        const ss = g.reduce((s, x) => s + (x - mg) ** 2, 0) + r.reduce((s, x) => s + (x - mr) ** 2, 0);
        const t = (mg - mr) / (Math.sqrt(ss / (b.length - 2) * (1 / g.length + 1 / r.length)) || 1e-9);
        if (t > SURE && mg - mr >= 1 && (!top || t > top.t)) top = { name, low: b[i].d, high: b[j - 1].d, gain: mg - mr, n: b.length, t };
      }
      if (top) out.push(top);
    }
    return out.sort((p, q) => q.t - p.t);
  }
  return { MIN, MINLAB, reagent, best };
})();
if (typeof module !== 'undefined') module.exports = Learn;
