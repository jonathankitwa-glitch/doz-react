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
  // C et F en t/h
  pull(C, F) { return C / F * 100; }
};
if (typeof module !== 'undefined') module.exports = Calc;
