// Fabrique les fichiers PDF, PNG et XLSX sur le téléphone, sans réseau ni bibliothèque.
// rows : calculs du plus ancien au plus récent ; info : sous-titre (filtre, période, date d'export).
const Export = (() => {
  const W = 595, H = 842, M = 32, LINE = 18, BLUE = '#0b3a8f', INK = '#10182b', MUTE = '#566078', DOSE = '#a8400c', RULE = '#d5dae4';
  const COLS = [['Heure', M], ['Calcul', 72], ['Volume', 196], ['Temps', 258], ['Conc.', 308], ['C sec', 378], ['Aliment.', 436], ['Résultat', 498]];
  const clean = s => String(s).replace(/[\u202f\u00a0]/g, ' ');
  const n = x => x === undefined ? '' : clean(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: x < 1 ? 3 : x < 10 ? 2 : x < 1000 ? 1 : 0 }).format(x));
  const unit = (x, u) => x === undefined ? '' : n(x) + ' ' + u;
  const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const day = t => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const bytes = s => new TextEncoder().encode(s);

  // Mise en page du PDF : liste de pages, chacune une liste de textes et de rectangles.
  const ruler = document.createElement('canvas').getContext('2d');
  function fit(s, size, bold, max) {
    ruler.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, sans-serif`; s = clean(s);
    if (ruler.measureText(s).width <= max) return s;
    while (s && ruler.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }
  function layout(rows, info) {
    const pages = []; let p, y, d = '';
    const text = (s, x, size, color, bold, max = W - M - x) => p.push({ s: fit(s, size, bold, max), x, y, size, color, bold });
    const rect = (x, top, w, h, color) => p.push({ x, y: top, w, h, color });
    const open = () => {
      p = []; pages.push(p); rect(0, 0, W, 60, BLUE);
      y = 28; text('Doz React : historique', M, 17, '#ffffff', true); y = 47; text(info, M, 10, '#ffffff', false);
      y = 80; COLS.forEach(([c, x]) => text(c, x, 9, MUTE, true)); rect(M, 86, W - 2 * M, 1, INK); y = 86;
    };
    const head = s => { y += 24; text(s, M, 11, INK, true); y += 4; };
    open();
    for (const e of rows) {
      const dd = day(e.t), fresh = dd !== d; d = dd;
      if (y + LINE + (fresh ? 28 : 0) > H - 44) { open(); head(fresh ? dd : dd + ' (suite)'); } else if (fresh) head(dd);
      y += LINE - 4;
      const v = e.k === 'l' ? [hm(e.t), e.n, '', '', '', '', '', unit(e.v, '%')] : [hm(e.t), e.n, unit(e.ml, 'mL'), unit(e.s, 's'), unit(e.c, 'g/L'), unit(e.C, 't/h'), unit(e.F, 't/h'), (e.u === 'mV' ? '-' : '') + unit(e.v, e.k === 'p' ? '%' : e.k === 'm' ? e.u : 'g/t')];
      v.forEach((s, i) => text(s, COLS[i][1], i === 7 ? 10 : 9, i === 7 ? DOSE : INK, i === 1 || i === 7, (COLS[i + 1]?.[1] ?? W - M + 4) - COLS[i][1] - 4));
      if (e.k === 'l') text(`Alimentation ${n(e.f)} %, concentré ${n(e.c)} %` + (e.r === undefined ? ', par le mass pull' : `, rejets ${n(e.r)} %`), 196, 9, INK, false, 296);
      y += 4; rect(M, y, W - 2 * M, .5, RULE);
    }
    pages.forEach((q, i) => { p = q; y = H - 20; text(`Page ${i + 1} sur ${pages.length}`, M, 9, MUTE, false); });
    return pages;
  }

  // PDF : texte sélectionnable, police Helvetica standard, encodage Windows-1252.
  const WIN = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, 'Œ': 140, 'œ': 156 };
  const win = s => [...s].map(c => { const k = WIN[c] ?? c.charCodeAt(0); return k < 32 || k > 255 ? '?' : (c === '(' || c === ')' || c === '\\' ? '\\' : '') + String.fromCharCode(k); }).join('');
  const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  function pdf(rows, info) {
    const pages = layout(rows, info), obj = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}]>>`,
      ...['Helvetica', 'Helvetica-Bold'].map(f => `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`)];
    pages.forEach((p, i) => {
      const c = p.map(o => o.s === undefined ? `${rgb(o.color)} rg ${o.x} ${H - o.y - o.h} ${o.w} ${o.h} re f`
        : `BT ${rgb(o.color)} rg /F${o.bold ? 2 : 1} ${o.size} Tf ${o.x} ${H - o.y} Td (${win(o.s)}) Tj ET`).join('\n');
      obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${6 + 2 * i} 0 R>>`, `<</Length ${c.length}>>\nstream\n${c}\nendstream`);
    });
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at = [];
    obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i);
    return b;
  }

  // Image : seulement l'heure ronde de la tournée, le tonnage et les résultats.
  // groups : [{ t, F, rows: [{ n, v, k }] }]
  const MAXIMG = 10;
  async function png(groups) {
    const IW = 440, PAD = 22, TOP = 58, MAXH = 1100, k = 2, pages = []; let y = Infinity, d = '';
    for (const g of groups) {
      const dd = day(g.t), h = 42 + 32 * g.rows.length + 14; let fresh = dd !== d;
      if (y + h + (fresh ? 34 : 0) > MAXH) { pages.push({ ops: [], h: 0 }); y = TOP; fresh = true; }
      const q = pages.at(-1); d = dd;
      if (fresh) { q.ops.push(['day', dd, y]); y += 34; }
      q.ops.push(['round', g, y]); y += h; q.h = y + 8;
    }
    if (pages.length > MAXIMG) return null;
    const out = [], cv = document.createElement('canvas'), c = cv.getContext('2d');
    const put = (s, x, yy, size, color, bold, right) => { c.fillStyle = color; c.textAlign = right ? 'right' : 'left'; c.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, sans-serif`; c.fillText(clean(s), x, yy); };
    for (const [i, p] of pages.entries()) {
      cv.width = IW * k; cv.height = Math.ceil(p.h * k); c.scale(k, k);
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, IW, p.h); c.fillStyle = BLUE; c.fillRect(0, 0, IW, 46);
      put('Doz React', PAD, 30, 18, '#ffffff', true); if (pages.length > 1) put(`${i + 1} / ${pages.length}`, IW - PAD, 30, 14, '#ffffff', false, true);
      for (const [type, o, yy] of p.ops) {
        if (type === 'day') { put(o, PAD, yy + 22, 15, MUTE, true); continue; }
        put(String(new Date(o.t).getHours()).padStart(2, '0') + 'h00', PAD, yy + 28, 24, INK, true);
        put(`Tonnage ${n(o.F)} t/h`, IW - PAD, yy + 27, 17, INK, true, true);
        c.fillStyle = INK; c.fillRect(PAD, yy + 38, IW - 2 * PAD, 1.5);
        o.rows.forEach((r, j) => { const b = yy + 42 + 32 * j;
          const v = (r.u === 'mV' ? '-' : '') + n(r.v) + (r.k === 'd' ? ' g/t' : r.k === 'm' ? ' ' + r.u : ' %'); put(v, IW - PAD, b + 22, 18, DOSE, true, true);
          put(fit(r.n, 16, false, IW - 2 * PAD - 130), PAD, b + 22, 16, INK, false);
          c.fillStyle = RULE; c.fillRect(PAD, b + 31, IW - 2 * PAD, 1); });
      }
      out.push(await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('image')), 'image/png')));
    }
    cv.width = cv.height = 0;
    return out;
  }

  // XLSX : archive ZIP non compressée de quelques fichiers XML.
  const CRC = Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const le = (...v) => v.flatMap(([x, size]) => Array.from({ length: size }, (_, i) => Math.floor(x / 2 ** (8 * i)) & 255));
    const parts = [], dir = []; let pos = 0, dirSize = 0;
    for (const [name, text] of files) {
      const nm = bytes(name), b = bytes(text), meta = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [nm.length, 2], [0, 2]];
      const loc = Uint8Array.from([...le([0x04034b50, 4], ...meta), ...nm]);
      const cen = Uint8Array.from([...le([0x02014b50, 4], [20, 2], ...meta, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]), ...nm]);
      parts.push(loc, b); dir.push(cen); pos += loc.length + b.length; dirSize += cen.length;
    }
    return new Blob([...parts, ...dir, Uint8Array.from(le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [dirSize, 4], [pos, 4], [0, 2]))]);
  }
  function xlsx(rows) {
    const esc = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    const str = (s, st) => `<c t="inlineStr" s="${st}"><is><t xml:space="preserve">${esc(s)}</t></is></c>`, num = (x, st) => x === undefined ? '<c/>' : `<c s="${st}"><v>${x}</v></c>`;
    const head = ['Date', 'Heure', 'Calcul', 'Volume (mL)', 'Temps (s)', 'Concentration (g/L)', 'Concentré sec (t/h)', 'Alimentation (t/h)', 'Dose (g/t)', 'Mass pull (%)', 'Teneur alim. (%)', 'Teneur conc. (%)', 'Teneur rejets (%)', 'Récupération ou dépression (%)', 'ORP (mV)', 'Dolomite alim. (%)'];
    const body = rows.map(e => { const d = new Date(e.t), date = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 25569;
      return '<row>' + num(date, 2) + num((d.getHours() * 60 + d.getMinutes()) / 1440, 3) + str(e.n, 0) + [e.ml, e.s, e.k === 'l' ? undefined : e.c, e.C, e.F].map(x => num(x, 0)).join('')
        + num(e.k === 'd' ? e.v : undefined, 4) + num(e.k === 'p' ? e.v : undefined, 4) + (e.k === 'l' ? num(e.f, 0) + num(e.c, 0) + num(e.r, 0) + num(e.v, 4) : '<c/><c/><c/><c/>') + (e.k === 'm' ? (e.u === 'mV' ? num(-e.v, 0) : '<c/>' + num(e.v, 0)) : '') + '</row>'; }).join('');
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', S = `xmlns="${NS}spreadsheetml/2006/main"`, R = `${NS}officeDocument/2006/relationships`, T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook ${S} xmlns:r="${R}"><sheets><sheet name="Historique" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${X}<styleSheet ${S}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B3A8F"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="20" applyNumberFormat="1"/><xf numFmtId="2" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${X}<worksheet ${S}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="12" customWidth="1"/><col min="3" max="16" width="20" customWidth="1"/></cols><sheetData><row>${head.map(s => str(s, 1)).join('')}</row>${body}</sheetData><autoFilter ref="A1:P${rows.length + 1}"/></worksheet>`]]);
  }
  return { pdf, png, xlsx, MAXIMG };
})();
