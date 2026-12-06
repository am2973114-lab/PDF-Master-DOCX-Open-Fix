// Arabic PDF layout helper for @pdf-lib/fontkit (DejaVuSans.ttf OpenType shaping)

export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\uFE70-\uFEFF]/.test(text);
}

/**
 * Prepares a logical Arabic+Latin/digits string for @pdf-lib/fontkit.
 * fontkit natively applies OpenType Arabic GSUB shaping and reverses the entire
 * run visually for PDF LTR glyph placement, which would otherwise reverse embedded
 * numbers and Latin runs (e.g. 2026 -> 6202). Pre-reversing LTR runs cancels
 * that reversal so both Arabic words and numbers/Latin tokens display and extract accurately.
 */
export function shapeArabicForPdfLib(text: string): string {
  if (!hasArabic(text)) return text;
  // Swap parentheses for visual RTL mirroring and pre-reverse embedded LTR alphanumeric runs
  return text
    .replace(/[()]/g, (ch) => (ch === '(' ? ')' : '('))
    .replace(/[A-Za-z0-9]+(?:[.,:/-][A-Za-z0-9]+)*/g, (match) =>
      Array.from(match).reverse().join('')
    );
}

/**
 * Normalizes text extracted by pdfjs-dist from PDFs (NFKC folds any legacy
 * Presentation Forms-B glyphs back into standard Arabic Unicode).
 */
export function normalizeExtractedArabic(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFKC')
    .replace(/\u200B|\u200E|\u200F|\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
