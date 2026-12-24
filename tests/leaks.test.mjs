// Pages that are redacted, deleted or split off must be gone from the new file, not only out of sight.
// Each PDF here has a secret on page 1 and one way in which page 2 leads back to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFString, PDFRawStream, PDFDict, StandardFonts, decodePDFRawStream } from '@cantoo/pdf-lib';
import * as ops from '../src/js/ops.js';

const N = PDFName.of, SECRET = 'SECRET88012245';
const hex = (s) => Buffer.from(s).toString('hex').toUpperCase();
const LOOKS = [SECRET, hex(SECRET), [...SECRET].map((c) => `00${hex(c)}`).join('')];
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AR//Z', 'base64');

/** How many objects of the file, opened up, hold these words. */
async function holding(bytes, looks = LOOKS) {
  const doc = await PDFDocument.load(bytes);
  return doc.context.enumerateIndirectObjects().filter(([, o]) => {
    let s = o.toString();
    if (o instanceof PDFRawStream) { s = o.dict.toString(); if (!s.includes('DCTDecode')) s += Buffer.from(decodePDFRawStream(o).decode()).toString('latin1'); }
    return looks.some((x) => s.toUpperCase().includes(x.toUpperCase()));
  }).length;
}
async function make(change) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) doc.addPage([600, 800]).drawText(i === 1 ? SECRET : `KEEP${i}`, { x: 60, y: 700, size: 24, font });
  await doc.flush();
  await change?.({ doc, font, c: doc.context, pages: doc.getPages() });
  return doc.save({ updateFieldAppearances: false });
}
const drawing = (c, words, more = {}) => c.register(c.stream(words, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 600, 800], ...more }));
const note = (c, page, o) => page.node.addAnnot(c.register(c.obj({ Type: 'Annot', Rect: [60, 300, 200, 330], ...o })));

const cases = {
  'nothing special': null,
  'a link': ({ c, pages: [a, b] }) => note(c, b, { Subtype: 'Link', Dest: [a.ref, 'Fit'] }),
  'a link with an action': ({ c, pages: [a, b] }) => note(c, b, { Subtype: 'Link', A: { S: 'GoTo', D: [a.ref, 'Fit'] } }),
  'form boxes in one group': ({ doc, font, pages: [a, b] }) => {
    const form = doc.getForm(), one = form.createTextField('person.account'), two = form.createTextField('person.city');
    one.setText(SECRET); one.addToPage(a, { x: 60, y: 600, font });
    two.setText('KANDY'); two.addToPage(b, { x: 60, y: 600, font });
  },
  'a button that hides a box on another page': ({ doc, font, c, pages: [a, b] }) => {
    const box = doc.getForm().createTextField('account'); box.setText(SECRET); box.addToPage(a, { x: 60, y: 600, font });
    note(c, b, { Subtype: 'Link', A: { S: 'Hide', T: box.acroField.getWidgets()[0].dict.context.getObjectRef(box.acroField.dict) } });
  },
  'one list of pictures for all pages': ({ c, pages: [a, b] }) => {
    const list = c.obj({ XObject: { One: drawing(c, SECRET), Two: drawing(c, 'KEEPTWO') } });
    a.node.set(N('Resources'), list); a.node.set(N('Contents'), c.register(c.stream('/One Do')));
    b.node.set(N('Resources'), list); b.node.set(N('Contents'), c.register(c.stream('/Two Do')));
  },
  'one list of pictures, inside a drawing': ({ c, pages: [, b] }) => {
    const list = c.register(c.obj({ XObject: { One: drawing(c, SECRET), Two: drawing(c, 'KEEPTWO') } }));
    b.node.set(N('Resources'), c.obj({ XObject: { Out: drawing(c, '/Two Do', { Resources: list }) } })); b.node.set(N('Contents'), c.register(c.stream('/Out Do')));
  },
  'an article': ({ c, pages: [a, b] }) => {
    const [x, y] = [c.nextRef(), c.nextRef()];
    c.assign(x, c.obj({ P: a.ref, N: y, V: y, R: [0, 0, 9, 9] })); c.assign(y, c.obj({ P: b.ref, N: x, V: x, R: [0, 0, 9, 9] }));
    a.node.set(N('B'), c.obj([x])); b.node.set(N('B'), c.obj([y]));
  },
  'the reading structure': ({ c, pages: [a, b] }) => {
    const root = c.nextRef(), said = c.register(c.obj({ S: 'P', P: root, Pg: a.ref, ActualText: PDFString.of(SECRET) }));
    c.assign(root, c.obj({ Type: 'StructTreeRoot', K: [said] }));
    note(c, b, { Subtype: 'Link', A: { S: 'GoTo', SD: [said, 'Fit'], D: [b.ref, 'Fit'] } });
  },
  'data of the program that made it': ({ c, pages: [, b] }) => b.node.set(N('PieceInfo'), c.obj({ App: { Private: c.register(c.stream(SECRET)) } })),
  'a signature that points at the whole file': ({ doc, c, pages: [, b] }) => {
    doc.catalog.set(N('Said'), PDFString.of(SECRET));
    note(c, b, { Subtype: 'Widget', FT: 'Sig', T: PDFString.of('sig'), V: c.register(c.obj({ Type: 'Sig', Reference: [{ Data: c.trailerInfo.Root }] })) });
  },
};
for (const [name, change] of Object.entries(cases)) test(`nothing of a removed page stays: ${name}`, async () => {
  const bytes = await make(change);
  assert.ok(await holding(bytes), 'the secret is in the PDF to start with');
  const made = {
    redact: await ops.replacePages(bytes, new Map([[0, { jpg: JPG, width: 600, height: 800 }]]), { strict: true }),
    delete: await ops.arrange(bytes, [{ index: 1 }, { index: 2 }]),
    split: (await ops.split(bytes, [[0], [1, 2]]))[1],
  };
  for (const [how, out] of Object.entries(made)) {
    assert.equal(await holding(out), 0, how);
    assert.ok(await holding(out, ['KEEP3', hex('KEEP3')]), `${how} keeps the other pages`);
  }
  assert.ok(await holding((await ops.split(bytes, [[0], [1, 2]]))[0]), 'the split-off page itself is whole');
});

test('what the other pages use is kept', async () => {
  const shared = await ops.arrange(await make(cases['one list of pictures, inside a drawing']), [{ index: 1 }]);
  assert.equal(await holding(shared, ['KEEPTWO']), 1);
  // A drawing without a list of its own uses the list of the page, so that list must keep what it needs.
  const old = await make(({ c, pages: [, b] }) => {
    b.node.set(N('Resources'), c.obj({ XObject: { Out: drawing(c, '/A#42 Do'), AB: drawing(c, 'KEEPTWO') } })); b.node.set(N('Contents'), c.obj([c.register(c.stream('/Ou')), c.register(c.stream('/Out Do'))]));
  });
  assert.equal(await holding(await ops.arrange(old, [{ index: 1 }]), ['KEEPTWO']), 1);
  const form = await ops.arrange(await make(cases['form boxes in one group']), [{ index: 1 }]);
  assert.ok(await holding(form, [[...'KANDY'].map((x) => `00${hex(x)}`).join('')]), 'the answer in the box that stays');
});

test('links between pages that stay still work', async () => {
  const bytes = await make(({ c, pages: [, b, d] }) => note(c, b, { Subtype: 'Link', Dest: [d.ref, 'Fit'] }));
  const out = await PDFDocument.load(await ops.arrange(bytes, [{ index: 1 }, { index: 2 }]));
  const link = out.context.lookup(out.getPage(0).node.Annots().get(0), PDFDict);
  assert.equal(link.lookup(N('Dest')).get(0), out.getPage(1).ref);
});

test('redact makes no file when a page cannot be read', async () => {
  const bytes = await make(({ c, pages: [, b] }) => {
    b.node.set(N('Resources'), c.obj({ XObject: { One: drawing(c, SECRET) } }));
    b.node.set(N('Contents'), c.register(c.stream('junk', { Filter: 'Unknown' })));
  });
  const pictures = new Map([[0, { jpg: JPG, width: 600, height: 800 }]]);
  await assert.rejects(ops.replacePages(bytes, pictures, { strict: true }), ops.UserError);
  await ops.replacePages(bytes, pictures);
});
