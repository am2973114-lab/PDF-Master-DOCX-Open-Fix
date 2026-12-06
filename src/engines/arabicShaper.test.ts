import test from 'node:test';
import assert from 'node:assert/strict';
import { hasArabic, normalizeExtractedArabic, shapeArabicForPdfLib } from './arabicShaper';

test('hasArabic detects Arabic characters and ignores pure Latin', () => {
  assert.equal(hasArabic('تقرير المبيعات'), true);
  assert.equal(hasArabic('Financial Report 2026'), false);
});

test('shapeArabicForPdfLib pre-reverses embedded numbers and Latin tokens in Arabic strings', () => {
  const input = 'تقرير المبيعات 2026 - 2500 ر.س (4K)';
  const prepared = shapeArabicForPdfLib(input);
  assert.ok(prepared.includes('6202'));
  assert.ok(prepared.includes('0052'));
  assert.ok(prepared.includes('K4'));
});

test('shapeArabicForPdfLib leaves pure English strings unchanged', () => {
  const en = 'Q4 Financial Report 2026 - $4,850.00';
  assert.equal(shapeArabicForPdfLib(en), en);
});

test('normalizeExtractedArabic folds Presentation Forms-B via NFKC', () => {
  assert.equal(normalizeExtractedArabic('\uFE8D\uFEDF\uFE9F\uFEE3\uFE8E\uFEDF\uFEF2'), 'الجمالي');
  assert.equal(normalizeExtractedArabic('تقرير   المبيعات\u200F'), 'تقرير المبيعات');
});
