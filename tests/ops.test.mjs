import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from '@cantoo/pdf-lib';
import * as ops from '../src/js/ops.js';
import { unpredict } from '../src/js/compress.js';
import { textPdf } from './make-fixtures.mjs';

const count = async (b) => (await PDFDocument.load(b)).getPageCount();

test('page ranges', () => {
  assert.deepEqual(ops.parseRanges('1-3, 5, 8-', 9), [[0, 1, 2], [4], [7, 8]]);
  for (const bad of ['', 'x', '0-2', '4-2', '1-99', '1--2']) assert.throws(() => ops.parseRanges(bad, 9), ops.UserError);
  assert.deepEqual(ops.chunk(5, 2), [[0, 1], [2, 3], [4]]);
});

test('merge, split and arrange keep the right pages', async () => {
  const a = await textPdf(2), b = await textPdf(3);
  assert.equal(await count(await ops.merge([a, b])), 5);
  assert.deepEqual(await Promise.all((await ops.split(b, [[0, 1], [2]])).map(count)), [2, 1]);
  const out = await PDFDocument.load(await ops.arrange(b, [{ index: 2, turn: 90 }, { index: 0, turn: -90 }]));
  assert.deepEqual(out.getPages().map((p) => p.getRotation().angle), [90, 270]);
  await assert.rejects(ops.arrange(b, []), ops.UserError);
});

test('protect and unlock', async () => {
  const locked = await ops.protect(await textPdf(1), 'pässword 1');
  await assert.rejects(ops.open(locked), ops.UserError);
  await assert.rejects(ops.unlock(locked, 'wrong'), /did not open/);
  assert.equal(await count(await ops.unlock(locked, 'pässword 1')), 1);
  await assert.rejects(ops.unlock(await textPdf(1), 'x'), /no password/);
});

test('visible page maths follows rotation', async () => {
  for (const [turn, w, x, y] of [[0, 400, 10, 20], [90, 600, 380, 10], [180, 400, 390, 580], [270, 600, 20, 590]]) {
    const view = ops.visible((await PDFDocument.load(await textPdf(1, { rotate: turn }))).getPage(0));
    assert.equal(view.width, w);
    assert.deepEqual(view.at(10, 20), { x, y });
  }
});

test('damaged files give a readable message', async () => {
  await assert.rejects(ops.open(new Uint8Array([1, 2, 3])), ops.UserError);
});

test('PNG row filters are reversed', () => {
  // Row 1 uses Sub, row 2 uses Up.
  assert.deepEqual([...unpredict(new Uint8Array([1, 10, 5, 5, 2, 1, 1, 1]), 3, 2, 1)], [10, 15, 20, 11, 16, 21]);
});
