/* FES Emergency Report — shared helpers loaded on demand:
   file saving (browser + Android app), CSV, Excel (.xlsx writer & reader), PDF (jsPDF), ERR/Preliminary/dashboard
   reports, Leaflet maps, QR codes and device notifications. (c) 2026 Leoghynizm */
(function () {
  "use strict";
  if (window.FESX) return;
  const BASE = (function () { const s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, "") : new URL("vendor/", document.baseURI).href; })();
  const loaded = {};
  function script(name) {
    if (loaded[name]) return loaded[name];
    return (loaded[name] = new Promise((ok, no) => { const s = document.createElement("script"); s.src = BASE + name; s.onload = ok; s.onerror = () => { loaded[name] = null; no(new Error("Gagal memuat " + name)); }; document.head.appendChild(s); }));
  }
  function css(name) { if (loaded[name]) return; loaded[name] = 1; const l = document.createElement("link"); l.rel = "stylesheet"; l.href = BASE + name; document.head.appendChild(l); }

  /* ------------------------------------------------------------------ text helpers */
  const pad = n => String(n).padStart(2, "0");
  const dt = t => { if (t == null || t === "") return "-"; const d = new Date(+t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const hm = t => { if (t == null) return "-"; const d = new Date(+t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const date = t => { if (t == null) return "-"; const d = new Date(+t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); };
  const dur = ms => { if (ms == null || isNaN(ms) || ms < 0) return "-"; const m = Math.round(ms / 60000); return Math.floor(m / 60) + ":" + pad(m % 60); };
  /* jsPDF's built-in fonts are Latin-1 only: map the few typographic characters the app uses */
  const L1 = s => String(s == null ? "" : s).replace(/[·•]/g, "-").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/‹/g, "<").replace(/›/g, ">").replace(/…/g, "...").replace(/[^\x00-\xFF]/g, "?");
  const stamp = () => { const d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()); };
  const safeName = s => String(s).replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 80);

  /* ------------------------------------------------------------------ saving */
  function save(blob, name) {
    name = safeName(name);
    const nat = (function () { try { return window.FESNative || (window.top && window.top.FESNative); } catch (e) { return window.FESNative; } })();
    if (nat && nat.saveFile) {
      return new Promise(ok => { const r = new FileReader(); r.onload = () => { const b64 = String(r.result).split(",")[1] || ""; let res = false; try { res = nat.saveFile(name, blob.type || "application/octet-stream", b64); } catch (e) { } ok(res !== false); }; r.readAsDataURL(blob); });
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return Promise.resolve(true);
  }

  /* ------------------------------------------------------------------ CSV */
  function csv(rows, name) {
    const cell = v => { v = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return save(new Blob(["﻿" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }), name);
  }

  /* ------------------------------------------------------------------ ZIP (store) + XLSX writer */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    for (const [path, text] of files) {
      const name = enc.encode(path), data = typeof text === "string" ? enc.encode(text) : text, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)]);
  }
  const X = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  const colName = i => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  /** sheets: [{name, rows:[[...]], widths?:[..]}] — first row is the bold header. */
  function xlsxBlob(sheets) {
    const ws = sheets.map((sh, si) => {
      const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => { const ref = colName(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : "";
        return typeof v === "number" && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${X(v)}</t></is></c>`; }).join("") + "</row>").join("");
      const cols = (sh.widths || sh.rows[0].map((_, i) => Math.min(48, Math.max(10, ...sh.rows.slice(0, 200).map(r => String(r[i] == null ? "" : r[i]).length + 2))))).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
      return [`xl/worksheets/sheet${si + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`];
    });
    const files = [
      ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
      ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${X(String(s.name).replace(/[\\/?*[\]:]/g, " ").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D2A6B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`],
      ...ws];
    return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const xlsx = (sheets, name) => save(xlsxBlob(sheets), name);

  /* ------------------------------------------------------------------ table reader (CSV / XLSX) for imports */
  async function unzipEntries(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {}; let eocd = -1;
    for (let i = buf.byteLength - 22; i >= 0 && i > buf.byteLength - 70000; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("File Excel rusak");
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u8.subarray(ds, ds + csize);
      if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(name)) continue;
      if (method === 0) out[name] = new TextDecoder().decode(raw);
      else if (method === 8) { if (!window.DecompressionStream) throw new Error("Browser terlalu lama untuk membaca Excel. Simpan sebagai CSV."); out[name] = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text(); }
    }
    return out;
  }
  async function readTable(file) {
    if (/\.xlsx$/i.test(file.name)) {
      const e = await unzipEntries(await file.arrayBuffer()), P = new DOMParser();
      const ss = e["xl/sharedStrings.xml"] ? [...P.parseFromString(e["xl/sharedStrings.xml"], "application/xml").getElementsByTagName("si")].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join("")) : [];
      const sheet = P.parseFromString(e["xl/worksheets/sheet1.xml"] || "<x/>", "application/xml"), rows = [];
      for (const r of sheet.getElementsByTagName("row")) { const row = []; for (const c of r.getElementsByTagName("c")) { const ref = c.getAttribute("r") || "", col = ref.replace(/\d+/g, "").split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1; const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0];
          row[col] = t === "s" ? ss[+(v && v.textContent)] : t === "inlineStr" ? [...c.getElementsByTagName("t")].map(x => x.textContent).join("") : v ? v.textContent : ""; } rows.push(Array.from(row, x => x == null ? "" : String(x).trim())); }
      return rows.filter(r => r.some(Boolean));
    }
    let text = await file.text(); text = text.replace(/^﻿/, "");
    const sep = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { row.push(cur.trim()); cur = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur.trim()); rows.push(row); row = []; cur = ""; } else cur += ch; }
    if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
    return rows.filter(r => r.some(Boolean));
  }

  /* ------------------------------------------------------------------ PDF */
  async function jspdf() { if (!window.jspdf) await script("jspdf.umd.min.js"); if (!window.jspdf.jsPDF.API.autoTable) await script("jspdf.plugin.autotable.min.js"); return window.jspdf.jsPDF; }
  const NAVY = [29, 42, 107], RED = [215, 22, 31], INK = [21, 24, 33], MUT = [110, 116, 130];
  function header(doc, H, title, sub, logo) {
    const w = doc.internal.pageSize.getWidth();
    doc.setFillColor(...NAVY); doc.rect(0, 0, w, 26, "F"); doc.setFillColor(...RED); doc.rect(0, 26, w, 1.4, "F");
    let x = 14; if (logo) { try { doc.addImage(logo, "PNG", 12, 4, 18, 18); x = 34; } catch (e) { } }
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(L1(title), x, 12);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.text(L1([H.org, H.site].filter(Boolean).join("  -  ")), x, 18); if (sub) doc.text(L1(sub), x, 22.5);
    doc.setTextColor(...INK);
  }
  function footer(doc, H) {
    const n = doc.getNumberOfPages(), w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setDrawColor(220, 223, 230); doc.line(14, h - 12, w - 14, h - 12); doc.setFontSize(7.5); doc.setTextColor(...MUT);
      doc.text(L1((H.footer || "FES Emergency Report") + "  -  dicetak " + dt(Date.now())), 14, h - 7); doc.text(i + " / " + n, w - 14, h - 7, { align: "right" }); }
  }
  const tbl = (doc, y, head, body, opts) => { doc.autoTable(Object.assign({ startY: y, head: head ? [head.map(L1)] : undefined, body: body.map(r => r.map(c => L1(c))), theme: "grid", margin: { left: 14, right: 14 },
      styles: { fontSize: 8.6, cellPadding: 1.8, textColor: INK, lineColor: [222, 225, 232] }, headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" }, alternateRowStyles: { fillColor: [246, 247, 251] } }, opts || {})); return doc.lastAutoTable.finalY + 5; };
  const section = (doc, y, t) => { if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 18; } doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...NAVY); doc.text(L1(t), 14, y); doc.setTextColor(...INK); doc.setFont("helvetica", "normal"); return y + 3; };
  function routeBox(doc, y, route, geo) {
    const pts = (route || []).filter(p => isFinite(p.lat) && isFinite(p.lng)); if (pts.length < 2) return y;
    if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 18; }
    const W = doc.internal.pageSize.getWidth() - 28, Hh = 62, x0 = 14;
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; pts.forEach(p => { a = Math.min(a, p.lat); b = Math.max(b, p.lat); c = Math.min(c, p.lng); d = Math.max(d, p.lng); });
    const kx = Math.cos((a + b) / 2 * Math.PI / 180), sx = (d - c) * kx || 1e-6, sy = (b - a) || 1e-6, sc = Math.min((W - 16) / sx, (Hh - 16) / sy);
    const P = p => [x0 + 8 + ((p.lng - c) * kx * sc) + ((W - 16) - sx * sc) / 2, y + 8 + (b - p.lat) * sc + ((Hh - 16) - sy * sc) / 2];
    doc.setFillColor(240, 242, 246); doc.roundedRect(x0, y, W, Hh, 2, 2, "F");
    for (const leg of ["go", "back"]) { const seg = pts.filter(p => (p.leg || "go") === leg); if (seg.length < 2) continue; doc.setLineWidth(leg === "go" ? .9 : .6); doc.setDrawColor(...(leg === "go" ? RED : [80, 86, 100]));
      for (let i = 1; i < seg.length; i++) { const [x1, y1] = P(seg[i - 1]), [x2, y2] = P(seg[i]); doc.line(x1, y1, x2, y2); } }
    const mark = (p, col, t) => { if (!p) return; const [x, yy] = P(p); doc.setFillColor(...col); doc.circle(x, yy, 1.6, "F"); doc.setFontSize(7); doc.setTextColor(...INK); doc.text(t, x + 2.5, yy - 1.5); };
    const g = geo || {}; mark(g.start || pts[0], NAVY, "Start"); mark(g.arrival, RED, "TKP");
    doc.setFontSize(7.5); doc.setTextColor(...MUT); doc.text(L1(`Rute GPS ${pts.length} titik` + (g.arrival ? `  -  TKP ${(+g.arrival.lat).toFixed(5)}, ${(+g.arrival.lng).toFixed(5)}` : "")), x0, y + Hh + 4); doc.setTextColor(...INK);
    return y + Hh + 9;
  }
  /** ERR or Preliminary report for one incident (data from the server). opts: {kind:"err"|"prelim", header, logo, names:{id:name}, photos:[...], status, approval} */
  async function reportPdf(inc, opts) {
    opts = opts || {}; const JsPDF = await jspdf(); const doc = new JsPDF({ unit: "mm", format: "a4" }); const H = opts.header || {};
    const d = inc.data || inc, T = d.times || {}, p = d.prelim || {}, c = d.cas || {}, prelim = opts.kind === "prelim";
    const nm = id => (opts.names && opts.names[id]) ? opts.names[id] + " (" + id + ")" : id;
    const ver = prelim ? (p.version > 1 ? "UPDATE " + (p.version - 1) : "INITIAL") : ({ approved: "FINAL", submitted: "MENUNGGU PERSETUJUAN", revise: "PERLU REVISI" }[inc.status] || "DRAFT");
    header(doc, H, prelim ? "PRELIMINARY REPORT" : "EMERGENCY RESPONSE REPORT", (inc.no || d.no || "") + "  -  " + ver, opts.logo);
    let y = 34;
    const mileage = d.dist != null ? d.dist + " km (GPS)" : ((+d.distGo || 0) + (+d.distBack || 0)).toFixed(1) + " km";
    y = tbl(doc, y, null, [["Tanggal", date(T.dispatch), "No. laporan", inc.no || d.no || "-"], ["Wilayah", H.site || "-", "Lokasi", d.location || "-"],
      ["Response station", d.station || "-", "Mileage", mileage], ["Response type", (d.rtype || "-") + " / " + (d.itype || "-"), "Sub type", d.sub || "-"],
      ["Sumber informasi", d.source || "-", "Target time", (d.target || "-") + " mnt"]], { styles: { fontSize: 8.6, cellPadding: 1.8 }, columnStyles: { 0: { fontStyle: "bold", cellWidth: 32 }, 2: { fontStyle: "bold", cellWidth: 28 } } });
    if (d.detail) { y = section(doc, y, "Detail informasi"); y = tbl(doc, y, null, [[d.detail]]); }
    y = section(doc, y, "Waktu respons");
    const gap = T.arrival && T.dispatch && d.target ? Math.round((T.arrival - T.dispatch) / 60000 - (+d.target)) : null;
    y = tbl(doc, y, ["Dispatch", "Start", "Arrival", "Leave", "Return to Stn", "Total response", "On scene", "Respond", "Time gap"],
      [[hm(T.dispatch), hm(T.start), hm(T.arrival), hm(T.leave), hm(T.return), dur(T.arrival - T.dispatch), dur(T.arrival - T.start), dur(T.return - T.arrival), gap == null ? "-" : (gap > 0 ? "+" : "") + gap + " mnt"]]);
    y = section(doc, y, "Unit & personel");
    y = tbl(doc, y, null, [["Unit", (d.units || []).join(", ") || "-"], ["Personel on duty", (d.crew || []).map(nm).join(", ") || "-"]].concat((d.recall || []).map(r => [r.cat || "Bantuan", (r.name || "") + "  -  dipanggil " + hm(r.called) + (r.arrived ? ", tiba " + hm(r.arrived) : "")])), { columnStyles: { 0: { fontStyle: "bold", cellWidth: 38 } } });
    if (prelim || p.cond || p.hazard) { y = section(doc, y, "Preliminary report" + (p.sent ? "  -  dikirim " + dt(p.sent) : ""));
      y = tbl(doc, y, null, [["Kondisi", p.cond || "-"], ["Bahaya", p.hazard || "-"], ["Akses", p.access || "-"], ["Tindakan", p.actions || "-"], ["Rencana", p.plan || "-"]], { columnStyles: { 0: { fontStyle: "bold", cellWidth: 30 } } }); }
    if (!prelim) { const tot = ["am", "af", "cm", "cf", "im", "if"].reduce((a, k) => a + (+c[k] || 0), 0);
      y = section(doc, y, "Korban"); y = tbl(doc, y, ["Adult M", "Adult F", "Child M", "Child F", "Infant M", "Infant F", "Total", "Kondisi"], [[c.am || 0, c.af || 0, c.cm || 0, c.cf || 0, c.im || 0, c.if || 0, tot, (d.triage || []).join(", ") || "-"]]); }
    if ((d.chron || []).length) { y = section(doc, y, "Kronologi"); y = tbl(doc, y, ["Waktu", "Kejadian"], d.chron.map(x => [hm(x.t), x.txt || ""]), { columnStyles: { 0: { cellWidth: 18 } } }); }
    if ((d.route || []).length > 1) { if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 18; } y = section(doc, y, "Rute perjalanan"); y = routeBox(doc, y + 1, d.route, d.geo); }
    const photos = (opts.photos || []).filter(ph => /^data:image\/(jpeg|png)/.test(ph.url || "")).slice(0, 9);
    if (photos.length) { if (y > doc.internal.pageSize.getHeight() - 75) { doc.addPage(); y = 18; } y = section(doc, y, "Foto evidence"); const w = (doc.internal.pageSize.getWidth() - 28 - 8) / 3; let col = 0;
      for (const ph of photos) { if (y + w * .75 + 10 > doc.internal.pageSize.getHeight() - 16) { doc.addPage(); y = 18; col = 0; }
        try { doc.addImage(ph.url, /png/.test(ph.url) ? "PNG" : "JPEG", 14 + col * (w + 4), y, w, w * .75); } catch (e) { }
        doc.setFontSize(7); doc.setTextColor(...MUT); doc.text(L1((ph.stage || "") + "  " + hm(ph.t) + (ph.lat != null ? "  " + (+ph.lat).toFixed(5) + "," + (+ph.lng).toFixed(5) : "")), 14 + col * (w + 4), y + w * .75 + 3.5); doc.setTextColor(...INK);
        col++; if (col === 3) { col = 0; y += w * .75 + 8; } }
      if (col) y += w * .75 + 8; }
    if (!prelim) { y = section(doc, y + 2, "Persetujuan"); const a = opts.approval || {};
      y = tbl(doc, y, null, [["Status", ver], ["Diajukan", inc.submitted_at ? dt(inc.submitted_at) : "-"], ["Diputuskan", a.by ? a.by + "  -  " + dt(a.at) : "-"], ["Catatan", a.note || "-"]], { columnStyles: { 0: { fontStyle: "bold", cellWidth: 30 } } });
      if (y > doc.internal.pageSize.getHeight() - 45) { doc.addPage(); y = 24; }
      const w = doc.internal.pageSize.getWidth(); doc.setFontSize(8.5); doc.text("Disusun oleh,", 30, y + 4); doc.text("Disetujui oleh,", w - 70, y + 4);
      doc.line(20, y + 26, 80, y + 26); doc.line(w - 80, y + 26, w - 20, y + 26); doc.setFontSize(7.8); doc.setTextColor(...MUT);
      doc.text("Team Leader", 38, y + 30); doc.text("Koordinator FES", w - 64, y + 30); doc.setTextColor(...INK); }
    footer(doc, H);
    return save(doc.output("blob"), (prelim ? "Preliminary_" : "ERR_") + (inc.no || "laporan") + ".pdf");
  }
  /** ERR in Excel (form layout). */
  function reportXlsx(inc, opts) {
    opts = opts || {}; const d = inc.data || inc, T = d.times || {}, p = d.prelim || {}, c = d.cas || {}, H = opts.header || {};
    const nm = id => (opts.names && opts.names[id]) || id;
    const rows = [["EMERGENCY RESPONSE REPORT", inc.no || d.no || ""], ["Organisasi", H.org || ""], ["Tanggal", date(T.dispatch)], ["Wilayah", H.site || ""], ["Lokasi", d.location || ""], ["Response station", d.station || ""],
      ["Response type", d.rtype || ""], ["Incident type", d.itype || ""], ["Sub type", d.sub || ""], ["Mileage (km)", d.dist != null ? +d.dist : ""],
      ["Dispatch Call", hm(T.dispatch)], ["Start to scene", hm(T.start)], ["Arrival on scene", hm(T.arrival)], ["Leave scene", hm(T.leave)], ["Return to Stn", hm(T.return)],
      ["Total response time", dur(T.arrival - T.dispatch)], ["On scene time", dur(T.arrival - T.start)], ["Respond time", dur(T.return - T.arrival)], ["Target time (mnt)", d.target ? +d.target : ""],
      ["Unit", (d.units || []).join(", ")], ["Personel", (d.crew || []).map(nm).join(", ")],
      ["Korban (total)", ["am", "af", "cm", "cf", "im", "if"].reduce((a, k) => a + (+c[k] || 0), 0)], ["Kondisi korban", (d.triage || []).join(", ")],
      ["Kondisi", p.cond || ""], ["Bahaya", p.hazard || ""], ["Akses", p.access || ""], ["Tindakan", p.actions || ""], ["Rencana", p.plan || ""], ["Status", inc.status || ""]];
    const chron = [["Waktu", "Kejadian"]].concat((d.chron || []).map(x => [hm(x.t), x.txt || ""]));
    const route = [["Waktu", "Lintang", "Bujur", "Akurasi (m)", "Bagian"]].concat((d.route || []).map(r => [dt(r.t), +r.lat, +r.lng, r.a == null ? "" : +r.a, r.leg === "back" ? "Pulang" : "Berangkat"]));
    const sheets = [{ name: "ERR", rows, widths: [26, 70] }, { name: "Kronologi", rows: chron, widths: [10, 90] }]; if (route.length > 1) sheets.push({ name: "Rute GPS", rows: route });
    return xlsx(sheets, "ERR_" + (inc.no || "laporan") + ".xlsx");
  }
  /** Dashboard report. s: {title, filters, kpis:[[k,v]], perType:[[...]], rows:[...dashboard rows]} */
  async function dashboardPdf(s) {
    const JsPDF = await jspdf(); const doc = new JsPDF({ unit: "mm", format: "a4" }); const H = s.header || {};
    header(doc, H, "LAPORAN DASHBOARD RESPONS", s.filters, s.logo); let y = 34;
    y = section(doc, y, "Ringkasan"); y = tbl(doc, y, s.kpis.map(k => k[0]), [s.kpis.map(k => k[1])]);
    y = section(doc, y, "Per jenis respons"); y = tbl(doc, y, ["Jenis", "Respons", "Rata-rata total response (mnt)", "Sesuai target", "Korban"], s.perType);
    y = section(doc, y, "Daftar respons (" + s.rows.length + ")");
    y = tbl(doc, y, ["Tanggal", "No.", "Jenis", "Sub", "Lokasi", "Stn", "Total resp.", "Target", "Status"], s.rows.slice(-400).reverse().map(x => [dt(x.t), x.no || "", x.type, x.sub, x.place, x.st, x.trt == null ? "-" : (+x.trt).toFixed(1), x.tgt, x.status || ""]), { styles: { fontSize: 7.2, cellPadding: 1.2 } });
    footer(doc, H);
    return save(doc.output("blob"), "Laporan_dashboard_FES_" + stamp() + ".pdf");
  }

  /* ------------------------------------------------------------------ maps & QR */
  async function leaflet() { css("leaflet.css"); if (!window.L) await script("leaflet.js"); if (window.L && window.L.Icon && window.L.Icon.Default) window.L.Icon.Default.imagePath = BASE + "images/"; return window.L; }
  const TILE = { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: "&copy; OpenStreetMap" };
  async function qrSvg(text, size) { if (!window.qrcode) await script("qrcode.js"); const q = window.qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(), cell = Math.max(2, Math.floor((size || 220) / (n + 8)));
    let path = ""; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) path += `M${(c + 4) * cell} ${(r + 4) * cell}h${cell}v${cell}h-${cell}z`;
    const s = (n + 8) * cell; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" role="img" aria-label="Kode QR"><rect width="${s}" height="${s}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`; }

  /* ------------------------------------------------------------------ notifications */
  const topNav = () => { try { return window.top.navigator; } catch (e) { return navigator; } };
  function native() { try { return window.FESNative || (window.top && window.top.FESNative); } catch (e) { return window.FESNative; } }
  /** Device notification (Android app bridge, or the site's service worker). */
  async function notify(title, body, tag) {
    const n = native(); if (n && n.notify) { try { n.notify(String(title), String(body || ""), String(tag || "fes")); return true; } catch (e) { } }
    try { if (window.Notification && Notification.permission === "granted") { const reg = await topNav().serviceWorker.getRegistration(); if (reg) { await reg.showNotification(title, { body: body || "", tag: tag || "fes", icon: new URL("icons/icon-192.png", document.baseURI).href }); return true; } } } catch (e) { }
    return false;
  }
  const pushInfo = async () => {
    const n = native(); if (n && n.notify) return { kind: "android", on: !!(n.notifyEnabled && n.notifyEnabled()) };
    const nav = topNav(); if (!("serviceWorker" in nav) || !window.PushManager || !window.Notification) return { kind: "none" };
    const reg = await nav.serviceWorker.getRegistration(); const sub = reg ? await reg.pushManager.getSubscription() : null;
    return { kind: "web", on: !!sub && Notification.permission === "granted", denied: Notification.permission === "denied" };
  };
  const b64ToU8 = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), ch => ch.charCodeAt(0)); };
  async function pushEnable(api) {
    const n = native(); if (n && n.notify) { const ok = n.enableNotify ? n.enableNotify() : true; return { ok: ok !== false, kind: "android" }; }
    const nav = topNav(); if (!("serviceWorker" in nav) || !window.PushManager) return { ok: false, message: "Perangkat atau browser ini belum mendukung notifikasi. Di iPhone, pasang dulu lewat Safari → Tambahkan ke Layar Utama." };
    const perm = await Notification.requestPermission(); if (perm !== "granted") return { ok: false, message: "Izin notifikasi ditolak. Aktifkan di pengaturan browser untuk situs ini." };
    const reg = await nav.serviceWorker.ready; const k = await api.call("GET", "/push/key"); if (!k.ok) return { ok: false, message: k.message };
    let sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(k.key) });
    const j = sub.toJSON(); const r = await api.call("POST", "/push/subscribe", { endpoint: j.endpoint, keys: j.keys }); if (!r.ok) return { ok: false, message: r.message };
    await api.call("POST", "/push/test", {}); return { ok: true, kind: "web" };
  }
  async function pushDisable(api) {
    const n = native(); if (n && n.disableNotify) { n.disableNotify(); return { ok: true }; }
    const reg = await topNav().serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await api.call("POST", "/push/unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); } return { ok: true };
  }

  window.FESX = { save, csv, xlsx, xlsxBlob, readTable, reportPdf, reportXlsx, dashboardPdf, leaflet, TILE, qrSvg, notify, pushInfo, pushEnable, pushDisable, fmt: { dt, hm, date, dur, stamp } };
})();
