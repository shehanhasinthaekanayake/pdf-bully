// Ready-made layouts for Create PDF, and the paper sizes it offers.
//
// Each layout is a function that gets the width and height of the page in points (72 to an inch) and gives a list of pages,
// where every page is a list of things for the editor (see studio.js). Positions count from the top left.
//   put()     words that stay as they are, such as "Invoice"
//   example() words that show what goes there. They are not saved in the PDF until someone changes them.
//   slot()    an empty box, for words or a picture. Empty boxes are not saved in the PDF either.

export const PAPERS = [['a4', 'A4', 595.28, 841.89], ['letter', 'Letter', 612, 792], ['a5', 'A5', 419.53, 595.28], ['a3', 'A3', 841.89, 1190.55], ['legal', 'Legal', 612, 1008], ['square', 'Square', 595.28, 595.28], ['slide', 'Slide', 540, 960], ['card', 'Business card', 153, 243]];
export const MM = 72 / 25.4;

const INK = '#14263a', SOFT = '#51637a', BLUE = '#174f8a', PALE = '#eef2f6', WHITE = '#ffffff';
const put = (x, top, w, t, { size = 11, bold = false, italic = false, color = INK, family = 'sans', align = 'left', gap = 1.35 } = {}) => ({ type: 'text', runs: [{ t, s: { family, bold, italic, size, color } }], x, y: top + size * 0.95, w, indent: 0, gap, align });
const example = (x, top, w, t, look) => ({ ...put(x, top, w, t, look), sample: t });
export const slot = (x, y, w, h, takes = 'any') => ({ type: 'slot', x, y, w, h, takes });
export const block = (x, y, w, h, fill) => ({ type: 'shape', shape: 'rect', x, y, w, h, color: fill, width: 0, fill });
const frame = (x, y, w, h, color, width) => ({ type: 'shape', shape: 'rect', x, y, w, h, color, width, fill: null });
const rule = (x, y, w, color = '#cbd5e0', width = 1) => ({ type: 'shape', shape: 'line', x, y, w, h: 0, color, width, fill: null });

/** Rows of cells with a line under each. cols: [share of the width, heading, example, align]. */
function table(x, y, w, row, rows, cols, size, head = BLUE) {
  const out = [block(x, y, w, row, head)], pad = size * 0.7;
  for (let r = 0; r <= rows; r++) {
    let left = x;
    for (const [share, title, sample, align] of cols) {
      const cell = w * share, look = { size, align };
      out.push(r ? example(left + pad, y + r * row + (row - size * 1.2) / 2, cell - 2 * pad, sample, look) : put(left + pad, y + (row - size * 1.2) / 2, cell - 2 * pad, title, { ...look, bold: true, color: WHITE }));
      left += cell;
    }
    if (r) out.push(rule(x, y + (r + 1) * row, w));
  }
  return out;
}

const LOREM = 'Write your text here. Click these words and start typing. The lines break by themselves at the edge of the column.';

export const layouts = [
  {
    id: 'letter', name: 'Letter',
    make(W, H, k) {
      const m = W * 0.11, w = W - 2 * m, t = (n) => n * k, s = { size: t(11), gap: 1.45 };
      return [[
        example(m, t(60), w * 0.6, 'Your name', { size: t(20), bold: true }), example(m, t(88), w * 0.6, 'Your address\nPhone or email', { size: t(10), color: SOFT }), slot(W - m - t(80), t(55), t(80), t(60), 'picture'), rule(m, t(130), w, BLUE, 1.5),
        example(m, t(160), w * 0.6, 'Name of the person\nTheir address', s), example(m + w * 0.65, t(160), w * 0.35, 'Date', { ...s, align: 'right' }),
        example(m, t(235), w, 'What this letter is about', { size: t(13), bold: true }), example(m, t(272), w, 'Dear Sir or Madam,', s),
        example(m, t(302), w, 'Write your letter here. Say what you want in the first sentence, then explain why. The lines break by themselves at the edge of the page.', s),
        example(m, H - t(210), w, 'Yours faithfully,', s), slot(m, H - t(178), t(170), t(55), 'picture'), example(m, H - t(112), w * 0.6, 'Your name', s),
      ]];
    },
  },
  {
    id: 'invoice', name: 'Invoice',
    make(W, H, k) {
      const m = W * 0.08, w = W - 2 * m, t = (n) => n * k, s = { size: t(10) }, dim = { size: t(9), bold: true, color: SOFT }, row = t(27), top = t(285), end = top + row * 8 + t(18), right = m + w * 0.58, side = w * 0.42;
      const sum = (n, name, value, look) => [put(right, end + n * t(22), side * 0.5, name, { size: t(11), ...look }), example(right + side * 0.5, end + n * t(22), side * 0.5 - t(7), value, { size: t(11), align: 'right', ...look })];
      return [[
        slot(m, t(45), t(110), t(62), 'picture'), put(W - m - w * 0.45, t(45), w * 0.45, 'INVOICE', { size: t(30), bold: true, color: BLUE, align: 'right' }),
        example(W - m - w * 0.45, t(86), w * 0.45, 'Invoice number\nDate', { ...s, align: 'right' }),
        put(m, t(145), w * 0.45, 'FROM', dim), example(m, t(161), w * 0.45, 'Your business\nAddress\nPhone or email', s), put(m + w * 0.55, t(145), w * 0.45, 'BILL TO', dim), example(m + w * 0.55, t(161), w * 0.45, 'Customer name\nAddress\nPhone or email', s),
        rule(m, t(240), w), example(m, t(252), w, 'Pay by: date', { size: t(10), bold: true }),
        ...table(m, top, w, row, 7, [[0.5, 'Description', 'Item or service'], [0.12, 'Qty', '1', 'right'], [0.18, 'Price', '0.00', 'right'], [0.2, 'Amount', '0.00', 'right']], t(10)),
        ...sum(0, 'Subtotal', '0.00'), ...sum(1, 'Tax', '0.00'), rule(right, end + t(47), side, INK, 1.2), ...sum(2.45, 'Total', '0.00', { size: t(14), bold: true }),
        put(m, end, w * 0.5, 'HOW TO PAY', dim), example(m, end + t(16), w * 0.5, 'Bank and account number\nName on the account', s), example(m, H - t(62), w, 'Thank you for your business.', { size: t(10), color: SOFT, align: 'center' }),
      ]];
    },
  },
  {
    id: 'cv', name: 'CV',
    make(W, H, k) {
      const t = (n) => n * k, side = W * 0.34, p = W * 0.045, sw = side - 2 * p, x = side + p * 1.3, w = W - x - p * 1.3;
      const small = (y, title, text) => [put(p, y, sw, title, { size: t(11), bold: true, color: WHITE }), rule(p, y + t(19), sw, '#8fb4dc', 1), example(p, y + t(28), sw, text, { size: t(10), color: WHITE, gap: 1.5 })];
      const big = (y, title) => [put(x, y, w, title, { size: t(13), bold: true, color: BLUE }), rule(x, y + t(21), w)];
      const job = (y, a, b) => [example(x, y, w, a, { size: t(11), bold: true }), example(x, y + t(16), w, b, { size: t(9.5), color: SOFT }), example(x, y + t(33), w, 'Say what you did and what came out of it. Numbers help.', { size: t(10) })];
      return [[
        block(0, 0, side, H, BLUE), slot(p, t(45), sw, sw, 'picture'),
        ...small(t(80) + sw, 'CONTACT', 'Phone\nEmail\nTown'), ...small(t(205) + sw, 'SKILLS', 'First skill\nSecond skill\nThird skill\nFourth skill'), ...small(t(345) + sw, 'LANGUAGES', 'Language, level\nLanguage, level'),
        example(x, t(45), w, 'Your name', { size: t(28), bold: true }), example(x, t(82), w, 'The job you do or want', { size: t(13), color: SOFT }), example(x, t(115), w, 'Two or three sentences about you: your experience, what you are good at, and what you are looking for.', { size: t(10.5) }),
        ...big(t(190), 'Work'), ...job(t(222), 'Job title, company', 'From when until when'), ...job(t(305), 'Job title, company', 'From when until when'), ...job(t(388), 'Job title, company', 'From when until when'),
        ...big(t(485), 'Education'), ...job(t(517), 'Course or exam, school', 'Year'), ...big(t(615), 'References'), example(x, t(647), w, 'Name, job title, phone number\nName, job title, phone number', { size: t(10.5), gap: 1.6 }),
      ]];
    },
  },
  {
    id: 'report', name: 'Report',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.11, w = W - 2 * m, g = t(22), c = (w - g) / 2, s = { size: t(10.5), gap: 1.5 };
      return [[
        block(0, 0, W, H * 0.58, BLUE), example(m, H * 0.2, w, 'Title of the report', { size: t(40), bold: true, color: WHITE, gap: 1.1 }), example(m, H * 0.2 + t(105), w, 'A short line that says what it is about', { size: t(15), color: WHITE }),
        slot(m, H * 0.46, w, H * 0.33, 'picture'), example(m, H - t(110), w * 0.6, 'Your name or company', { size: t(12), bold: true }), example(m, H - t(90), w * 0.6, 'Date', { size: t(11), color: SOFT }),
      ], [
        example(m, t(60), w, 'First chapter', { size: t(24), bold: true, color: BLUE }), example(m, t(100), w, 'Start with the most important point, so people who read only this page still know the answer.', { size: t(13), color: SOFT, gap: 1.4 }),
        example(m, t(165), c, LOREM, s), example(m + c + g, t(165), c, LOREM, s), slot(m, t(290), w, t(210), 'picture'), example(m, t(507), w, 'What the picture shows', { size: t(9.5), italic: true, color: SOFT }),
        example(m, t(545), w, 'Second heading', { size: t(15), bold: true }), example(m, t(573), w, LOREM, s), rule(m, H - t(50), w), example(m, H - t(42), w * 0.7, 'Title of the report', { size: t(9), color: SOFT }), put(m + w * 0.7, H - t(42), w * 0.3, '2', { size: t(9), color: SOFT, align: 'right' }),
      ]];
    },
  },
  {
    id: 'flyer', name: 'Flyer',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.08, w = W - 2 * m;
      return [[
        block(0, 0, W, H, '#ffd84a'), slot(m, m, w, H * 0.42, 'picture'), example(m, m + H * 0.45, w, 'Big news here', { size: t(52), bold: true, align: 'center', gap: 1.05 }), example(m, m + H * 0.45 + t(68), w, 'One sentence that makes people want to come.', { size: t(17), align: 'center' }),
        block(m, H - t(205), w, t(110), INK), example(m, H - t(185), w, 'Day, date and time', { size: t(24), bold: true, color: WHITE, align: 'center' }), example(m, H - t(145), w, 'Name of the place, street, town', { size: t(14), color: WHITE, align: 'center' }), example(m, H - t(70), w, 'Phone number or website', { size: t(14), bold: true, align: 'center' }),
      ]];
    },
  },
  {
    id: 'certificate', name: 'Certificate', wide: true,
    make(W, H) {
      const k = Math.min(W / 842, H / 595), t = (n) => n * k, e = t(28), m = W * 0.14, w = W - 2 * m, y = (n) => (H - t(595)) / 2 + t(n), serif = { family: 'serif', align: 'center' };
      return [[
        frame(e, e, W - 2 * e, H - 2 * e, '#b48a2c', t(4)), frame(e + t(9), e + t(9), W - 2 * e - t(18), H - 2 * e - t(18), '#b48a2c', t(1)), put(m, y(95), w, 'Certificate', { ...serif, size: t(54), bold: true }), example(m, y(168), w, 'of achievement', { ...serif, size: t(22), italic: true, color: SOFT }),
        put(m, y(228), w, 'This is to certify that', { ...serif, size: t(15) }), example(m, y(258), w, 'Name of the person', { ...serif, size: t(36), italic: true, color: BLUE }), rule(W / 2 - t(190), y(310), t(380), '#b48a2c', t(1)),
        example(m, y(326), w, 'has completed the course, with the date and the place', { ...serif, size: t(15) }), slot(W / 2 - t(40), y(385), t(80), t(80), 'picture'),
        rule(m, y(470), t(170), INK, t(1)), example(m, y(476), t(170), 'Name, job title', { ...serif, size: t(12) }), rule(W - m - t(170), y(470), t(170), INK, t(1)), example(W - m - t(170), y(476), t(170), 'Date', { ...serif, size: t(12) }),
      ]];
    },
  },
  {
    id: 'newsletter', name: 'Newsletter',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.07, w = W - 2 * m, g = t(18), c = (w - 2 * g) / 3, s = { size: t(10), gap: 1.45 }, at = (n) => m + n * (c + g);
      const story = (n, y) => [example(at(n), y, c, 'Short headline', { size: t(14), bold: true }), example(at(n), y + t(22), c, LOREM, s)];
      return [[
        block(0, 0, W, t(105), BLUE), example(m, t(28), w * 0.7, 'Name of the newsletter', { size: t(28), bold: true, color: WHITE }), example(m + w * 0.7, t(39), w * 0.3, 'Month and year', { size: t(12), color: WHITE, align: 'right' }),
        slot(m, t(125), c * 2 + g, t(225), 'picture'), example(m, t(364), c * 2 + g, 'The main story', { size: t(24), bold: true }), example(m, t(398), c * 2 + g, LOREM, s),
        block(at(2), t(125), c, t(330), PALE), example(at(2) + t(12), t(138), c - t(24), 'In this issue', { size: t(14), bold: true, color: BLUE }), example(at(2) + t(12), t(168), c - t(24), 'First topic\nSecond topic\nThird topic\nDates to remember', { size: t(10.5), gap: 1.9 }),
        rule(m, t(478), w, BLUE, 1.5), ...story(0, t(495)), ...story(1, t(495)), ...story(2, t(495)), slot(m, t(680), w, Math.max(t(90), H - t(765)), 'any'), example(m, H - t(50), w, 'Phone, email or website', { size: t(10), color: SOFT, align: 'center' }),
      ]];
    },
  },
  {
    id: 'minutes', name: 'Meeting notes',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.09, w = W - 2 * m, s = { size: t(11), gap: 1.6 }, head = (y, x) => put(m, y, w, x, { size: t(13), bold: true, color: BLUE });
      const line = (y, a, b) => [put(m, y, w * 0.22, a, { size: t(11), bold: true }), example(m + w * 0.22, y, w * 0.78, b, { size: t(11) })];
      return [[
        example(m, t(50), w, 'Name of the meeting', { size: t(26), bold: true }), rule(m, t(94), w, BLUE, 2), ...line(t(110), 'Date', 'Day, time and place'), ...line(t(132), 'Present', 'Who was there'), ...line(t(154), 'Absent', 'Who could not come'),
        head(t(195), 'What we talked about'), example(m, t(218), w, '1. First topic\n2. Second topic\n3. Third topic', s), head(t(300), 'What we decided'), example(m, t(323), w, 'Write down each decision in one sentence.', s),
        head(t(405), 'Who does what'), ...table(m, t(430), w, t(29), 5, [[0.55, 'Task', 'What has to be done'], [0.25, 'Who', 'Name'], [0.2, 'By when', 'Date']], t(10.5)), example(m, H - t(75), w, 'Next meeting: date and time', { size: t(11), bold: true }),
      ]];
    },
  },
  {
    id: 'prices', name: 'Menu or price list',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.12, w = W - 2 * m, serif = { family: 'serif' }, out = [block(0, 0, W, H, '#fbf6ec'), example(m, t(55), w, 'Your business', { ...serif, size: t(36), bold: true, align: 'center' }), example(m, t(102), w, 'A few words about what you offer', { ...serif, size: t(14), italic: true, color: SOFT, align: 'center' }), rule(W / 2 - t(40), t(135), t(80), '#b48a2c', 2)];
      for (const [n, title] of ['First group', 'Second group', 'Third group'].entries()) {
        const y = t(160 + n * 200);
        out.push(example(m, y, w, title, { ...serif, size: t(20), bold: true, color: '#8a5a12' }));
        for (let r = 0; r < 4; r++) out.push(example(m, y + t(36 + r * 34), w * 0.75, 'Name of the item', { ...serif, size: t(13) }), example(m + w * 0.75, y + t(36 + r * 34), w * 0.25, '0.00', { ...serif, size: t(13), bold: true, align: 'right' }), rule(m, y + t(59 + r * 34), w, '#dccfb4', 0.7));
      }
      return [[...out, example(m, H - t(62), w, 'Address, phone and opening hours', { ...serif, size: t(11), color: SOFT, align: 'center' })]];
    },
  },
  {
    id: 'card', name: 'Business card', small: true,
    make(W, H) {
      const m = Math.min(W, H) * 0.09, w = W - 2 * m, bar = Math.min(W, H) * 0.045, logo = Math.min(W, H) * 0.3;
      return [[
        block(0, 0, W, bar, BLUE), slot(W - m - logo, m + bar, logo, logo, 'picture'), example(m, m + bar, w - logo - 6, 'Your name', { size: 13, bold: true, gap: 1.1 }), example(m, m + bar + 17 + (W < H ? 14 : 0), w - logo - 6, 'What you do', { size: 8, color: SOFT }),
        example(m, H - m - 46, w, 'Phone\nEmail\nWebsite', { size: 8, gap: 1.5 }),
      ]];
    },
  },
  {
    id: 'photos', name: 'Photo page',
    make(W, H, k) {
      const t = (n) => n * k, m = W * 0.07, w = W - 2 * m, g = t(12), c = (w - g) / 2, top = t(105), room = H - top - t(60) - 2 * g, a = room * 0.44, b = room * 0.28;
      return [[
        example(m, t(45), w, 'Title of your photos', { size: t(28), bold: true, align: 'center' }), slot(m, top, w, a, 'picture'), ...[0, 1].flatMap((r) => [0, 1].map((n) => slot(m + n * (c + g), top + a + g + r * (b + g), c, b, 'picture'))), example(m, H - t(45), w, 'Where and when', { size: t(11), color: SOFT, align: 'center' }),
      ]];
    },
  },
];

/** The ready-made layouts that make sense at a page size. A letter on a business card would be too small to read. */
export const fitting = (width, height) => layouts.filter((l) => !!l.small === (Math.min(width, height) < 250));

/** A ready-made layout at a page size, in the form the editor opens. */
export const madeFor = (l, width, height) => ({ v: 1, name: l.name, pages: l.make(width, height, Math.min(width / 595.28, height / 841.89)).map((items) => ({ width, height, items })) });
export const blank = (width, height) => ({ v: 1, name: 'My PDF', pages: [{ width, height, items: [] }] });

// ---------- layouts people make themselves ----------
// A box is either { takes, fill } or a split: { dir: 'across' | 'down', kids: [boxes], share: [parts of the whole] }.

const box = (takes = 'any') => ({ takes, fill: null });
const split = (dir, kids, share) => ({ dir, kids, share: share ?? kids.map(() => 1 / kids.length) });
export const patterns = [
  ['One box', () => box()],
  ['Two columns', () => split('across', [box(), box()])],
  ['Three columns', () => split('across', [box(), box(), box()])],
  ['Title and text', () => split('down', [box('heading'), box('text')], [0.12, 0.88])],
  ['Title and two columns', () => split('down', [box('heading'), split('across', [box('text'), box('text')])], [0.12, 0.88])],
  ['Column at the side', () => split('across', [box(), split('down', [box('heading'), box('text')], [0.12, 0.88])], [0.32, 0.68])],
  ['Picture on top', () => split('down', [box('picture'), box('heading'), split('across', [box('text'), box('text')])], [0.42, 0.1, 0.48])],
  ['Four boxes', () => split('down', [split('across', [box(), box()]), split('across', [box(), box()])])],
  ['Top, middle, bottom', () => split('down', [box('heading'), split('across', [box(), box(), box()]), box('text')], [0.14, 0.72, 0.14])],
];

/** Where everything is. Gives { boxes: [{ node, parent, n, x, y, w, h }], bars: [{ node, n, dir, x, y, w, h, room }] }. */
export const measure = (root, width, height, margin, gap) => measureIn(root, { x: margin, y: margin, w: width - 2 * margin, h: height - 2 * margin }, gap);
/** The same for a part of the page. A split can have its own space between its boxes. */
export function measureIn(root, area, space) {
  const boxes = [], bars = [];
  const visit = (node, x, y, w, h, parent, n) => {
    if (!node.dir) { boxes.push({ node, parent, n, x, y, w, h }); return; }
    const gap = node.gap ?? space, across = node.dir === 'across', room = (across ? w : h) - gap * (node.kids.length - 1);
    let at = across ? x : y;
    node.kids.forEach((kid, i) => {
      const long = room * node.share[i];
      if (across) visit(kid, at, y, long, h, node, i); else visit(kid, x, at, w, long, node, i);
      at += long;
      if (i < node.kids.length - 1) bars.push({ node, n: i, dir: node.dir, room, ...(across ? { x: at, y, w: gap, h } : { x, y: at, w, h: gap }) });
      at += gap;
    });
  };
  visit(root, area.x, area.y, area.w, area.h, null, 0);
  return { boxes, bars };
}
/** Turns a layout someone made into things for the editor. */
export function toItems(root, width, height, margin, gap) {
  const { boxes } = measure(root, width, height, margin, gap);
  return [...boxes.filter((b) => b.node.fill).map((b) => block(b.x, b.y, b.w, b.h, b.node.fill)), ...boxes.filter((b) => b.node.takes !== 'none').map((b) => slot(b.x, b.y, b.w, b.h, b.node.takes))];
}
