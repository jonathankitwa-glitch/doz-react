// Courbe d'une seule grandeur dans le temps, en SVG. Aucune interface ici.
const Curves = {
  // Trop de points pour l'écran : garde le minimum et le maximum de chaque colonne, jamais une moyenne qui cacherait un pic.
  thin(p, cols) {
    if (p.length <= cols * 2) return p;
    const t0 = p[0].t, span = p.at(-1).t - t0 || 1, out = []; let col = -1, lo, hi;
    const flush = () => { if (lo) out.push(...(lo === hi ? [lo] : lo.t <= hi.t ? [lo, hi] : [hi, lo])); };
    for (const x of p) { const c = Math.min(cols - 1, Math.floor((x.t - t0) / span * cols));
      if (c !== col) { flush(); col = c; lo = hi = x; } else { if (x.v < lo.v) lo = x; if (x.v > hi.v) hi = x; } }
    flush(); return out;
  },
  scale(p, w, h, from, to, band) {
    let lo = Infinity, hi = -Infinity; for (const x of p) { if (x.v < lo) lo = x.v; if (x.v > hi) hi = x.v; }
    if (band) { lo = Math.min(lo, band[0]); hi = Math.max(hi, band[1]); }
    const pad = (hi - lo) * .08 || Math.abs(hi) * .05 || 1, L = 50, R = 8, T = 8, B = 8, a = lo - pad, b = hi + pad;
    return { lo, hi, L, x: t => L + (to > from ? (t - from) / (to - from) : .5) * (w - L - R), y: v => T + (b - v) / (b - a) * (h - T - B) };
  },
  svg(p, { w, h = 104, from, to, color, band, fmt }) {
    const s = Curves.scale(p, w, h, from, to, band), n = x => x.toFixed(1), q = Curves.thin(p, Math.round((w - 58) / 2));
    const grid = [s.hi, s.lo].map((v, i) => i && s.hi === s.lo ? '' : `<line x1="${s.L}" x2="${w}" y1="${n(s.y(v))}" y2="${n(s.y(v))}" stroke="var(--line)"/><text x="${s.L - 6}" y="${n(s.y(v) + 4)}" text-anchor="end">${fmt(v)}</text>`).join('');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">`
      + (band ? `<rect x="${s.L}" width="${w - s.L}" y="${n(s.y(band[1]))}" height="${n(s.y(band[0]) - s.y(band[1]))}" fill="var(--line)" opacity=".4"/>` : '') + grid
      + `<polyline points="${q.map(x => n(s.x(x.t)) + ',' + n(s.y(x.v))).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
      + (p.length <= 15 ? p.map(x => `<circle cx="${n(s.x(x.t))}" cy="${n(s.y(x.v))}" r="4" fill="${color}" stroke="var(--card)" stroke-width="2"/>`).join('') : '')
      + `<g class="cur" visibility="hidden"><line y1="0" y2="${h}" stroke="var(--mute)"/><circle r="6" fill="${color}" stroke="var(--card)" stroke-width="2"/></g></svg>`;
  }
};
if (typeof module !== 'undefined') module.exports = Curves;
