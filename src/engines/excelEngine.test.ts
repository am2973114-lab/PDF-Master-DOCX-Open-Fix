import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSheetColumn,
  addSheetRow,
  buildXlsxBytes,
  deleteSheetColumn,
  deleteSheetRow,
  moveSheetColumn,
  parseXlsxBytes,
  updateSheetCell,
} from './excelEngine';
import { parsePageRange } from './pageRangeParser';
import { classifyAndParseCell } from './tableExtractor';

test('buildXlsxBytes and parseXlsxBytes round-trip real XLSX workbooks cleanly', () => {
  const wbData = {
    fileName: 'test.xlsx',
    sheets: [
      {
        id: 's1',
        name: 'فواتير',
        rtl: true,
        headers: ['رقم', 'المنتج', 'الكمية', 'الإجمالي'],
        rows: [
          ['1', 'شاشة 4K', '2', '3700 ر.س'].map(classifyAndParseCell),
          ['2', 'لوحة مفاتيح', '5', '1500 ر.س'].map(classifyAndParseCell),
        ],
        colWidths: [10, 20, 12, 16],
      },
    ],
  };

  const bytes = buildXlsxBytes(wbData);
  assert.ok(bytes.byteLength > 1000);

  const parsed = parseXlsxBytes(bytes, 'test.xlsx');
  assert.equal(parsed.sheets.length, 1);
  assert.equal(parsed.sheets[0].name, 'فواتير');
  assert.equal(parsed.sheets[0].rtl, true);
  assert.deepEqual(parsed.sheets[0].headers, ['رقم', 'المنتج', 'الكمية', 'الإجمالي']);
  assert.equal(parsed.sheets[0].rows.length, 2);
  assert.equal(parsed.sheets[0].rows[0][1].raw, 'شاشة 4K');
});

test('pure spreadsheet editing helpers mutate cells, rows, and columns deterministically', () => {
  const base = {
    id: 's1',
    name: 'Sheet1',
    rtl: false,
    headers: ['A', 'B'],
    rows: [[classifyAndParseCell('10'), classifyAndParseCell('20')]],
    colWidths: [12, 12],
  };

  const edited = updateSheetCell(base, 0, 1, '99.5%');
  assert.equal(edited.rows[0][1].type, 'percentage');

  const withRow = addSheetRow(edited);
  assert.equal(withRow.rows.length, 2);
  const removedRow = deleteSheetRow(withRow, 0);
  assert.equal(removedRow.rows.length, 1);

  const withCol = addSheetColumn(base, 'C');
  assert.deepEqual(withCol.headers, ['A', 'B', 'C']);
  const moved = moveSheetColumn(withCol, 0, 1);
  assert.deepEqual(moved.headers, ['B', 'A', 'C']);
  const removedCol = deleteSheetColumn(moved, 2);
  assert.deepEqual(removedCol.headers, ['B', 'A']);
});

test('parsePageRange parses ranges, commas, and Arabic commas safely', () => {
  assert.deepEqual(parsePageRange('1-3, 5، 2', 6), [1, 2, 3, 5]);
  assert.deepEqual(parsePageRange('', 4), [1, 2, 3, 4]);
  assert.deepEqual(parsePageRange('99', 4), []);
});
