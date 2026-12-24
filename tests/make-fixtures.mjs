// Makes the sample files the tests use.
import { PDFDocument, StandardFonts, degrees } from '@cantoo/pdf-lib';
import { deflateSync } from 'node:zlib';

export async function textPdf(pages, { rotate = 0, word = 'Page' } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`${word} ${i}`, { x: 50, y: 500, size: 40, font });
    if (rotate) page.setRotation(degrees(rotate));
  }
  return doc.save();
}

/** A page holding a large noisy picture stored without JPEG compression, like many scans. */
export async function picturePdf(side = 1500) {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const px = Buffer.alloc(side * side * 3);
  for (let y = 0, o = 0; y < side; y++) for (let x = 0; x < side; x++, o += 3) {
    const n = ((x * 7919 + y * 104729) % 23);
    px[o] = (x / side) * 220 + n; px[o + 1] = (y / side) * 220 + n; px[o + 2] = 90 + n;
  }
  const image = context.register(context.stream(deflateSync(px), { Type: 'XObject', Subtype: 'Image', Width: side, Height: side, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', Filter: 'FlateDecode' }));
  const page = doc.addPage([500, 600]);
  page.drawText('Caption stays text', { x: 50, y: 560, size: 20 });
  const key = page.node.newXObject('Im', image);
  const { pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject } = await import('@cantoo/pdf-lib');
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(400, 0, 0, 400, 50, 100), drawObject(key), popGraphicsState());
  return doc.save();
}

export async function formPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 500]);
  page.drawText('Name', { x: 40, y: 442, size: 12 });
  const form = doc.getForm();
  form.createTextField('name').addToPage(page, { x: 100, y: 435, width: 200, height: 22 });
  form.createCheckBox('agree').addToPage(page, { x: 100, y: 390, width: 16, height: 16 });
  const city = form.createDropdown('city');
  city.addOptions(['Colombo', 'Kandy']);
  city.addToPage(page, { x: 100, y: 340, width: 120, height: 22 });
  return doc.save();
}

/** A page that is only a picture of text, like a scan. */
export async function scanPdf(browser) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.setContent('<body style="font:44px Georgia;padding:60px"><p>Invoice for garden work</p><p>Total to pay is 4512 rupees</p>');
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(await page.screenshot());
  await page.close();
  doc.addPage([500, 300]).drawImage(image, { x: 0, y: 0, width: 500, height: 300 });
  return doc.save();
}
