/* A plain .xlsx made in the browser, nothing sent anywhere: each sheet with a bold frozen header and filters. Text cells
   are text, so a value that starts with = is never run as a formula.
   AWDPI_XLSX([{ name, cols: [{ label, width, type: "text" | "number" | "money" | "date" }], rows: [[value, …], …] }]) → Blob */
(() => {
  "use strict";
  const enc = new TextEncoder();
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  // Stored, not compressed: a few thousand rows stay small enough.
  function zip(files, type = "spreadsheetml.sheet") {
    const parts = [], dir = []; let at = 0;
    for (const [name, content] of files) {
      const n = enc.encode(name), b = enc.encode(content), sum = crc(b);
      const h = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const u4 = (x) => { v.setUint32(o, x, true); o += 4; }, u2 = (x) => { v.setUint16(o, x, true); o += 2; };
        u4(sig); if (extra) u2(20); u2(20); u2(0x0800); u2(0); u2(0); u2(0x5c21); u4(sum); u4(b.length); u4(b.length); u2(n.length); u2(0); if (extra) { u2(0); u2(0); u2(0); u4(0); u4(at); } return new Uint8Array(v.buffer); };
      dir.push(h(0x02014b50, true), n); const local = h(0x04034b50, false); parts.push(local, n, b); at += local.length + n.length + b.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0); const v = new DataView(new ArrayBuffer(22));
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
    return new Blob([...parts, ...dir, new Uint8Array(v.buffer)], { type: `application/vnd.openxmlformats-officedocument.${type}` });
  }
  // Characters XML does not allow are left out.
  const esc = (v) => String(v).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
  const STYLE = { text: 0, head: 1, date: 2, money: 3, number: 0 };
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006";
  window.AWDPI_XLSX = (sheets) => {
    const used = new Set(); // sheet names: 31 characters at most, no two alike
    const names = sheets.map((s) => { const b = String(s.name || "").replace(/[\\/?*[\]:]/g, " ").trim() || "Sheet"; let n = b.slice(0, 31); for (let i = 2; used.has(n.toLowerCase()); i++) n = `${b.slice(0, 27)} ${i}`; used.add(n.toLowerCase()); return n; });
    const cell = (v, type, ref) => {
      if (v === undefined || v === null || v === "") return "";
      if (type === "date" && /^\d{4}-\d{2}-\d{2}/.test(v)) return `<c r="${ref}" s="${STYLE.date}"><v>${Math.round(Date.parse(`${v.slice(0, 10)}T00:00:00Z`) / 864e5) + 25569}</v></c>`;
      if ((type === "number" || type === "money") && Number.isFinite(Number(v))) return `<c r="${ref}" s="${STYLE[type]}"><v>${Number(v)}</v></c>`;
      return `<c r="${ref}" s="${type === "head" ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v).slice(0, 32000))}</t></is></c>`;
    };
    const line = (cols, values, n, type) => `<row r="${n}">${values.map((v, i) => cell(v, type || cols[i].type, `${col(i)}${n}`)).join("")}</row>`;
    const each = (f) => sheets.map((s, i) => f(s, i + 1, names[i])).join("");
    return zip([
      ["[Content_Types].xml", `${HEAD}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((s, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ["_rels/.rels", `${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `${HEAD}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${each((s, n, name) => `<sheet name="${esc(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets><definedNames>${each((s, n, name) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${n - 1}" hidden="1">'${esc(name.replace(/'/g, "''"))}'!$A$1:$${col(s.cols.length - 1)}$${s.rows.length + 1}</definedName>`)}</definedNames></workbook>`],
      ["xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${P}/relationships">${each((s, n) => `<Relationship Id="rId${n}" Type="${R}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", `${HEAD}<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map(({ cols, rows }, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${HEAD}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"${i ? "" : ' tabSelected="1"'}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, k) => `<col min="${k + 1}" max="${k + 1}" width="${c.width || 14}" customWidth="1"/>`).join("")}</cols><sheetData>${line(cols, cols.map((c) => c.label), 1, "head")}${rows.map((r, k) => line(cols, r, k + 2)).join("")}</sheetData><autoFilter ref="A1:${col(cols.length - 1)}${rows.length + 1}"/></worksheet>`]),
    ]);
  };
  // A plain Word file (12-27): [["h1" | "h2" | "h3" | "p", text], ["table", [[head, …], [cell, …], …]]] → Blob
  window.AWDPI_DOCX = (blocks) => {
    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", run = (t, b) => `<w:r>${b ? "<w:rPr><w:b/></w:rPr>" : ""}${String(t).split("\n").map((x, i) => `${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${esc(x)}</w:t>`).join("")}</w:r>`;
    const para = (t, style, b) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${run(t, b)}</w:p>`, side = (n) => `<w:${n} w:val="single" w:sz="4" w:color="BFB6AD"/>`;
    const table = (rows) => `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(side).join("")}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${rows[0].map(() => "<w:gridCol/>").join("")}</w:tblGrid>${rows.map((r, i) => `<w:tr>${i ? "" : "<w:trPr><w:tblHeader/></w:trPr>"}${r.map((c) => `<w:tc><w:tcPr/>${para(c, "Cell", !i)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl><w:p/>`;
    const style = (id, name, size, more = "", rest = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:pPr>${more}</w:pPr><w:rPr>${rest}<w:sz w:val="${size}"/></w:rPr></w:style>`, hd = (n, size) => style(`H${n}`, `heading ${n}`, size, `<w:keepNext/><w:spacing w:before="${n === 1 ? 0 : 280}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/>`, "<w:b/>");
    return zip([
      ["[Content_Types].xml", `${HEAD}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
      ["_rels/.rels", `${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ["word/_rels/document.xml.rels", `${HEAD}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ["word/styles.xml", `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${hd(1, 36)}${hd(2, 28)}${hd(3, 24)}${style("Cell", "Table text", 20, '<w:spacing w:before="40" w:after="40"/>')}</w:styles>`],
      ["word/document.xml", `${HEAD}<w:document xmlns:w="${W}"><w:body>${blocks.map(([k, v]) => (k === "table" ? table(v) : para(v, { h1: "H1", h2: "H2", h3: "H3" }[k]))).join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1200" w:bottom="1300" w:left="1200" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ], "wordprocessingml.document");
  };
})();
