// PDF to Word, Excel and PowerPoint, made in the browser.
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, HeadingLevel, AlignmentType, WidthType, BorderStyle, LineRuleType, TableLayoutType, LevelFormat, HeightRule, Footer, Header, PageNumber } from 'docx';
import writeExcel from 'write-excel-file/browser';
import PptxGenJS from 'pptxgenjs';
import { UserError } from './errors.js';
import { extract, pictures, addColours, crop, fillAt, brightness } from './extract.js';
import { readLayout, segments } from './layout.js';

const twip = (pt) => Math.round(pt * 20);
const SCAN = 'No text found. This PDF is probably a scan. Use Scan to text instead.';

async function* pagesOf(view, say) {
  let letters = 0;
  for (let n = 1; n <= view.numPages; n++) {
    say(`Reading page ${n} of ${view.numPages}`);
    const page = await view.getPage(n);
    const data = await extract(page);
    letters += data.runs.reduce((s, r) => s + r.text.trim().length, 0);
    yield { page, data, n };
    page.cleanup();
  }
  if (!letters) throw new UserError(SCAN);
}

// ---------- Word ----------

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

function wordRuns(runs, { shaded = false } = {}) {
  return runs.map((r) => new TextRun({
    text: r.text, bold: r.bold, italics: r.italic, size: Math.max(8, Math.round(r.size * 2)), font: r.font,
    // Pale letters that sat on a coloured box would vanish on a white page.
    color: r.color && r.color !== '000000' && (shaded || brightness(r.color) < 190) ? r.color : undefined,
  }));
}

function wordPara(p, { align, breakBefore = false, level, shaded, tight = false } = {}) {
  const indent = {};
  if (p.list) { indent.left = twip(Math.max(12, p.left + (p.textX - p.x))); indent.hanging = twip(Math.max(9, p.textX - p.x)); }
  else if (!align && !p.centred && !p.atRight && p.left > 4) indent.left = twip(p.left);
  const children = wordRuns(p.runs, { shaded });
  if (p.list === 'number') children.unshift(new TextRun({ text: `${p.runs.marker}\t`, size: Math.round(p.size * 2), font: p.runs[0]?.font }));
  for (const t of p.tabs ?? []) children.push(new TextRun({ text: '\t' }), ...wordRuns(t.runs));
  return new Paragraph({
    children, indent, pageBreakBefore: breakBefore, heading: level,
    numbering: p.list === 'bullet' ? { reference: 'dots', level: 0 } : undefined,
    tabStops: p.tabs?.map((t) => ({ type: 'left', position: twip(t.x) })),
    alignment: ALIGN[align ?? (p.centred ? 'center' : p.atRight ? 'right' : 'left')],
    spacing: { before: tight ? 0 : twip(Math.min(p.gap, 60)), after: 0, ...(p.pitch && p.pitch > p.size * 1.25 ? { line: twip(p.pitch), lineRule: LineRuleType.AT_LEAST } : {}) },
  });
}

function wordTable(t, pics, limit) {
  const total = t.widths.reduce((a, b) => a + b, 0);
  const widths = t.widths.map((w) => twip(w * Math.min(1, limit / total)));
  const line = t.ruled ? { style: BorderStyle.SINGLE, size: 4, color: '808080' } : { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const borders = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };
  const top = (i) => Math.min(...t.cells.filter((c) => c.row === i && (t.ruled || c.lines.length)).map((c) => c.y));
  const heightOf = (i) => { const h = i + 1 < t.rows ? top(i + 1) - top(i) : 0; return Number.isFinite(h) && h > 0 ? h * 0.97 : 0; };
  const rows = Array.from({ length: t.rows }, (_, i) => new TableRow({
    height: heightOf(i) ? { value: twip(heightOf(i)), rule: HeightRule.ATLEAST } : undefined,
    children: t.cells.filter((c) => c.row === i).map((c) => {
      const fill = t.ruled ? fillAt(pics, c.x + 2.5, c.y + 2.5) : 'FFFFFF';
      const shaded = fill !== 'FFFFFF' && brightness(fill) < 250;
      return new TableCell({
        columnSpan: c.colSpan, rowSpan: c.rowSpan, width: { size: widths.slice(c.col, c.col + c.colSpan).reduce((a, b) => a + b, 0), type: WidthType.DXA },
        shading: shaded ? { fill, color: 'auto', type: 'clear' } : undefined,
        margins: { top: 40, bottom: 40, left: t.ruled ? 80 : 0, right: 80 },
        children: c.paras.length ? c.paras.map((p, k) => wordPara({ ...p, left: 0 }, { align: c.align, shaded, tight: !k })) : [new Paragraph({ children: [] })],
      });
    }),
  }));
  return new Table({ rows, columnWidths: widths, borders, layout: TableLayoutType.FIXED, width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA } });
}

/** Finds lines repeated at the top or bottom of most pages, so they become a real header and footer. */
export function repeated(all) {
  const seen = new Map();
  const edge = (r, d) => (r.y < d.height * 0.08 ? 'header' : r.y > d.height * 0.92 ? 'footer' : null);
  const key = (r, d) => `${edge(r, d)}|${Math.round(r.y / 3)}|${Math.round(r.size)}|${r.text.replace(/\d+/g, '#').trim()}`;
  all.forEach((d) => new Set(d.runs.filter((r) => edge(r, d) && r.text.trim()).map((r) => key(r, d))).forEach((k) => seen.set(k, (seen.get(k) ?? 0) + 1)));
  const need = Math.max(2, all.length * 0.6);
  return { is: (r, d) => edge(r, d) && (seen.get(key(r, d)) ?? 0) >= need, edge };
}

function strip(runs, data, n, total) {
  if (!runs.length) return null;
  const left = Math.min(...data.runs.map((r) => r.x));
  const lines = [];
  for (const s of segments(runs).sort((a, b) => a.y - b.y || a.x - b.x)) { const l = lines.at(-1); if (l && Math.abs(l[0].y - s.y) < 3) l.push(s); else lines.push([s]); }
  return lines.map((line) => new Paragraph({
    tabStops: line.map((s) => ({ type: 'left', position: twip(Math.max(1, s.x - left)) })),
    children: line.flatMap((s, i) => [...(i || s.x - left > 4 ? [new TextRun({ text: '\t' })] : []), ...s.runs.map((r) => new TextRun({
      size: Math.round(r.size * 2), font: r.font, bold: r.bold, italics: r.italic, color: r.color,
      children: r.text.split(/(\d+)/).filter(Boolean).map((t) => (Number(t) === n ? PageNumber.CURRENT : Number(t) === total ? PageNumber.TOTAL_PAGES : t)),
    }))]),
  }));
}

export async function toWord(view, say) {
  const pages = [], all = [];
  for await (const { data } of pagesOf(view, say)) all.push(data);
  const repeat = repeated(all);
  let header = null, footer = null;
  for (const [i, data] of all.entries()) {
    say(`Converting page ${i + 1} of ${all.length}`);
    const page = await view.getPage(i + 1);
    const pics = await pictures(page, 2);
    addColours(data.runs, pics);
    const own = data.runs.filter((r) => repeat.is(r, data));
    header ??= strip(own.filter((r) => repeat.edge(r, data) === 'header'), data, i + 1, all.length);
    footer ??= strip(own.filter((r) => repeat.edge(r, data) === 'footer'), data, i + 1, all.length);
    data.runs = data.runs.filter((r) => !own.includes(r));
    const layout = readLayout(data);
    let bottom = null;
    for (const b of layout.blocks) {
      if (b.type === 'image') b.file = await crop(pics, b);
      if (b.type === 'table') b.word = wordTable(b, pics, data.width - Math.min(layout.left, 72) * 1.2);
      // Space above each block, measured from the bottom of the one before it.
      const top = b.type === 'image' || b.ruled ? b.y : b.y - (b.size ?? b.cells.find((c) => c.lines.length)?.lines[0].size ?? 10) * 0.95;
      b.gap = bottom === null ? 0 : Math.max(0, Math.min(60, top - bottom - (b.type === 'para' ? 1 : 3)));
      bottom = b.type === 'image' ? b.y + b.h : b.type === 'para' ? b.lines.at(-1).y + b.size * 0.25 : Math.max(...b.cells.map((c) => (b.ruled ? c.y + c.h : (c.lines.at(-1)?.y ?? 0) + 2)));
    }
    pages.push({ ...layout, pageWidth: data.width, pageHeight: data.height, runs: data.runs });
    for (const c of [pics.full, pics.bare]) c.width = c.height = 0;
    page.cleanup();
  }
  say('Writing the Word file');
  // Bigger text gets a higher heading level across the whole document.
  const sizes = [...new Set(pages.flatMap((p) => p.blocks.filter((b) => b.heading).map((b) => Math.round(b.size))))].sort((a, b) => b - a);
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  const sections = [];
  for (const p of pages) {
    const children = [];
    const last = sections.at(-1);
    const same = last && Math.abs(last.w - p.pageWidth) < 2 && Math.abs(last.h - p.pageHeight) < 2;
    let first = same;
    for (const b of p.blocks) {
      if (first && b.type !== 'para') children.push(new Paragraph({ children: [], pageBreakBefore: true, spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } }));
      if (b.type === 'para') children.push(wordPara(b, { breakBefore: first, level: b.heading ? levels[Math.min(2, sizes.indexOf(Math.round(b.size)))] : undefined }));
      else if (b.type === 'table') children.push(...(b.gap > 3 && !first ? [new Paragraph({ children: [], spacing: { before: 0, after: 0, line: twip(b.gap), lineRule: LineRuleType.EXACT } })] : []), b.word, new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } }));
      else {
        const room = p.pageWidth - 2 * Math.min(p.left, 72), s = Math.min(1, room / b.w);
        const middle = Math.abs(b.x + b.w / 2 - p.pageWidth / 2) < 8;
        children.push(new Paragraph({ alignment: middle ? AlignmentType.CENTER : undefined, indent: middle ? undefined : { left: twip(Math.max(0, Math.min(b.x - p.left, room - b.w * s))) }, pageBreakBefore: false, spacing: { before: twip(b.gap), after: 0 },
          children: [new ImageRun({ type: b.file.type, data: b.file.data, transformation: { width: (b.w * s * 96) / 72, height: (b.h * s * 96) / 72 } })] }));
      }
      first = false;
    }
    const tops = p.runs.map((r) => r.y - r.size), lows = p.runs.map((r) => r.y);
    const margin = { top: Math.min(72, ...tops), bottom: Math.min(72, ...lows.map((y) => p.pageHeight - y)) };
    if (same) {
      last.children.push(...children);
      last.left = Math.min(last.left, p.left); last.right = Math.min(last.right, p.pageWidth - p.left - p.width);
      last.top = Math.min(last.top, margin.top); last.bottom = Math.min(last.bottom, margin.bottom);
    } else sections.push({ w: p.pageWidth, h: p.pageHeight, left: p.left, right: p.pageWidth - p.left - p.width, ...margin, children });
  }
  const clamp = (v) => twip(Math.max(18, Math.min(90, v)));
  const doc = new Document({
    numbering: { config: [{ reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT }] }] },
    styles: { default: { document: { run: { font: 'Arial', size: 22 } }, ...Object.fromEntries(['heading1', 'heading2', 'heading3'].map((h) => [h, { run: { color: '000000' }, paragraph: { spacing: { before: 0, after: 0 } } }])) } },
    sections: sections.map((s) => ({ headers: header ? { default: new Header({ children: header }) } : undefined, footers: footer ? { default: new Footer({ children: footer }) } : undefined, properties: { page: { size: { width: twip(Math.min(s.w, s.h)), height: twip(Math.max(s.w, s.h)), orientation: s.w > s.h ? 'landscape' : 'portrait' }, margin: { left: clamp(s.left), right: clamp(s.right), top: clamp(s.top - 4), bottom: twip(footer ? 36 : Math.max(18, Math.min(72, s.bottom * 0.6))), header: 320, footer: 320 } } }, children: s.children })),
  });
  return Packer.toBlob(doc);
}

// ---------- Excel ----------

/** "$1,100.50" -> a real number with a matching format. Codes, phone numbers and dates stay as text. */
export function cellValue(text) {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\()?([-+−]?)\s*([$€£¥₹]|Rs\.?|LKR|USD|EUR)?\s*([-−]?)(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d+)?\s*(%)?(\))?$/.exec(t);
  if (!m || (!!m[1] !== !!m[8]) || (/^0\d/.test(m[5]) && !m[6]) || m[5].replace(/,/g, '').length > 15) return { value: t, type: String };
  const digits = m[6] ? m[6].length - 1 : 0;
  let value = Number(m[5].replace(/,/g, '') + (m[6] ?? ''));
  if (m[1] || /[-−]/.test(m[2] + m[4])) value = -value;
  if (m[7]) value = Number((value / 100).toPrecision(15));
  const plain = `${m[5].includes(',') ? '#,##0' : '0'}${digits ? `.${'0'.repeat(digits)}` : ''}`;
  const format = m[7] ? `${plain}%` : m[3] ? `"${m[3]}"${plain}` : plain;
  return { value, type: Number, ...(format === '0' ? {} : { format }) };
}

const csvCell = (t) => (/[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);

export async function toExcel(view, say, { csv = false } = {}) {
  const sheets = [];
  for await (const { data, n } of pagesOf(view, say)) {
    const { blocks } = readLayout({ ...data, figures: data.figures.filter((f) => f.text) });
    let count = 0;
    for (const t of blocks.filter((b) => b.type === 'table')) {
      const rows = Array.from({ length: t.rows }, () => Array(t.widths.length).fill(''));
      for (const c of t.cells) rows[c.row][c.col] = c.text;
      const head = t.cells.filter((c) => c.row === 0 && c.text);
      const bold = head.length > 0 && head.every((c) => c.lines.every((l) => l.runs.every((r) => r.bold || !r.text.trim())));
      const prev = sheets.at(-1);
      const total = (w) => w.reduce((a, b) => a + b, 0);
      // The same table carried over to the next page goes in the same sheet.
      if (prev && !count && prev.page === n - 1 && prev.widths.length === t.widths.length && prev.ruled === t.ruled && t.widths.every((w, i) => Math.abs(w / total(t.widths) - prev.widths[i] / total(prev.widths)) < 0.04)) {
        prev.rows.push(...(rows[0].join('|') === prev.rows[0].join('|') ? rows.slice(1) : rows));
        prev.page = n;
      } else sheets.push({ name: `Page ${n}${count ? ` table ${count + 1}` : ''}`, rows, widths: t.widths, ruled: t.ruled, bold, page: n });
      count++;
    }
  }
  if (!sheets.length) throw new UserError('No tables found in this PDF. This tool only saves tables, so try PDF to Word or PDF to text for the rest.');
  if (csv) return { tables: sheets.length, csv: sheets.map((s) => ({ name: s.name, text: `\ufeff${s.rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}` })) };
  say('Writing the Excel file');
  const blob = await writeExcel(sheets.map((s) => ({
    sheet: s.name,
    data: s.rows.map((r, i) => r.map((text) => { const v = cellValue(text); return v && s.bold && !i ? { ...v, fontWeight: 'bold' } : v; })),
    columns: s.widths.map((_, c) => ({ width: Math.min(60, Math.max(9, ...s.rows.map((r) => r[c].length + 2))) })),
  }))).toBlob();
  return { blob, tables: sheets.length };
}

// ---------- PowerPoint ----------

/** Lines that sit directly under each other become one text box. */
export function textBoxes(runs) {
  const boxes = [];
  for (const s of segments(runs).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const b = boxes.findLast((q) => { const l = q.at(-1); return Math.abs(l.x - s.x) < 3 && Math.abs(l.size - s.size) < 1 && s.y - l.y > 0 && s.y - l.y < s.size * 1.6; });
    if (b) b.push(s); else boxes.push([s]);
  }
  return boxes;
}

export async function toPowerPoint(view, say) {
  const pptx = new PptxGenJS();
  let shape = null;
  for await (const { page, data } of pagesOf(view, say)) {
    if (!shape) {
      // PowerPoint keeps one slide size, so the first page sets it.
      const s = Math.min(1, 50 / (Math.max(data.width, data.height) / 72));
      shape = { w: (data.width / 72) * s, h: (data.height / 72) * s };
      pptx.defineLayout({ name: 'PDF', width: shape.w, height: shape.h });
      pptx.layout = 'PDF';
    }
    const s = Math.min(shape.w / data.width, shape.h / data.height);
    const dx = (shape.w - data.width * s) / 2, dy = (shape.h - data.height * s) / 2;
    const pics = await pictures(page, Math.min(2.5, 1600 / data.width));
    addColours(data.runs, pics);
    const slide = pptx.addSlide();
    const image = pics.bare.toDataURL('image/png'), jpg = pics.bare.toDataURL('image/jpeg', 0.9);
    slide.addImage({ data: image.length < jpg.length * 1.5 ? image : jpg, x: dx, y: dy, w: data.width * s, h: data.height * s });
    for (const lines of textBoxes(data.runs.filter((r) => !r.drawn))) {
      const parts = lines.flatMap((l, i) => l.runs.map((r, k) => ({ text: r.text, options: { bold: r.bold, italic: r.italic, fontFace: r.font, fontSize: Math.max(1, Math.round(r.size * s * 72 * 10) / 10), color: r.color ?? '000000', breakLine: k === l.runs.length - 1 && i < lines.length - 1 } })));
      const x = lines[0].x, top = lines[0].y - lines[0].size * 0.95, w = Math.max(...lines.map((l) => l.w)), h = lines.at(-1).y - top + lines.at(-1).size * 0.3;
      const pitch = lines.length > 1 ? (lines.at(-1).y - lines[0].y) / (lines.length - 1) : 0;
      slide.addText(parts, { x: dx + x * s, y: dy + top * s, w: w * s * 1.02 + 0.05, h: h * s, margin: 0, wrap: false, valign: 'top', ...(pitch ? { lineSpacing: pitch * s * 72 } : {}) });
    }
    for (const c of [pics.full, pics.bare]) c.width = c.height = 0;
  }
  return pptx.write({ outputType: 'blob' });
}

window.pdfToolsOffice = { toWord, toExcel, toPowerPoint };
