import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCsvDocument, escapeCsvCell } from './csv';

test('escapeCsvCell neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell('+1+2'), "'+1+2");
  assert.equal(escapeCsvCell('-cmd|calc'), "'-cmd|calc");
  assert.equal(escapeCsvCell('@HYPERLINK("http://evil")'), "\"'@HYPERLINK(\"\"http://evil\"\")\"");
  assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(escapeCsvCell('\r=1+1'), "\"'\r=1+1\"");
});

test('escapeCsvCell quotes commas, quotes, newlines, and handles nullish values', () => {
  assert.equal(escapeCsvCell('Alpha, Beta'), '"Alpha, Beta"');
  assert.equal(escapeCsvCell('He said "ok"'), '"He said ""ok"""');
  assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell(42), '42');
});

test('buildCsvDocument builds multi-line escaped CSV output', () => {
  const csv = buildCsvDocument(
    ['Project', 'Progress', 'Formula'],
    [
      ['OpsPilot Core', 92, '=2+2'],
      ['EthioShop, Web', 65, 'Normal'],
    ]
  );
  assert.equal(
    csv,
    'Project,Progress,Formula\nOpsPilot Core,92,\'=2+2\n"EthioShop, Web",65,Normal'
  );
});
