import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/reader/viewer-model.js', import.meta.url), 'utf8');
const { safeLink } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const pdf = '/api/books/82661648/pdf?v=example.pdf';
const page = 'http://localhost:3000/82661648';

test('retains external PDF links when the PDF URL is relative', () => {
  assert.equal(safeLink('https://www.amazon.com/exec/obidos/ASIN/1665931116', pdf, page), 'https://www.amazon.com/exec/obidos/ASIN/1665931116');
  assert.equal(safeLink('mailto:reader@example.com', pdf, page), 'mailto:reader@example.com');
  assert.equal(safeLink('../other.pdf', pdf, page), 'http://localhost:3000/api/books/other.pdf');
  assert.equal(safeLink('javascript:alert(1)', pdf, page), null);
});
