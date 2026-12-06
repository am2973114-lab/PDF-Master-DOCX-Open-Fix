import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAndParseCell, extractTablesFromTextItems } from './tableExtractor';
import type { ExtractedTextItem } from '../types';

test('classifyAndParseCell parses numbers, currencies, percentages, and dates', () => {
  const cur = classifyAndParseCell('$1,250.50');
  assert.equal(cur.type, 'currency');
  assert.equal(cur.value, 1250.5);

  const sar = classifyAndParseCell('2500 ر.س');
  assert.equal(sar.type, 'currency');
  assert.equal(sar.value, 2500);

  const pct = classifyAndParseCell('15.5%');
  assert.equal(pct.type, 'percentage');
  assert.ok(Math.abs((pct.value as number) - 0.155) < 1e-6);

  const dt = classifyAndParseCell('2026-11-21');
  assert.equal(dt.type, 'date');
  assert.equal(dt.value, '2026-11-21');

  const idCode = classifyAndParseCell('00145');
  assert.equal(idCode.type, 'text');
  assert.equal(idCode.value, '00145');
});

test('extractTablesFromTextItems splits two tables on the same page and builds structured rows', () => {
  const items: ExtractedTextItem[] = [
    // Table 1 header (y=100)
    { str: 'ID', x: 50, y: 100, width: 20, height: 10, pageNumber: 1 },
    { str: 'Product', x: 140, y: 100, width: 50, height: 10, pageNumber: 1 },
    { str: 'Price', x: 280, y: 100, width: 35, height: 10, pageNumber: 1 },
    // Table 1 row 1 (y=124)
    { str: '101', x: 50, y: 124, width: 22, height: 10, pageNumber: 1 },
    { str: 'Tablet Pro', x: 140, y: 124, width: 60, height: 10, pageNumber: 1 },
    { str: '$450.00', x: 280, y: 124, width: 45, height: 10, pageNumber: 1 },
    // Large vertical gap -> Table 2 (y=240)
    { str: 'Region', x: 50, y: 240, width: 40, height: 10, pageNumber: 1 },
    { str: 'Tax', x: 180, y: 240, width: 25, height: 10, pageNumber: 1 },
    // Table 2 row 1 (y=264)
    { str: 'North', x: 50, y: 264, width: 35, height: 10, pageNumber: 1 },
    { str: '15%', x: 180, y: 264, width: 24, height: 10, pageNumber: 1 },
  ];

  const map = new Map<number, ExtractedTextItem[]>([[1, items]]);
  const { sheets } = extractTablesFromTextItems(map);
  assert.equal(sheets.length, 2);
  assert.deepEqual(sheets[0].headers, ['ID', 'Product', 'Price']);
  assert.equal(sheets[0].rows[0][1].raw, 'Tablet Pro');
  assert.equal(sheets[0].rows[0][2].type, 'currency');
  assert.deepEqual(sheets[1].headers, ['Region', 'Tax']);
  assert.equal(sheets[1].rows[0][1].type, 'percentage');
});
