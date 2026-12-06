import JSZip from 'jszip';
import type { ExcelSheetData } from '../types';
import { hasArabic } from './arabicShaper';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildParagraphXml(text: string, isBold = false, isHeading = false): string {
  const rtl = hasArabic(text);
  const pPr = `<w:pPr>${rtl ? '<w:bidi/>' : ''}${isHeading ? '<w:spacing w:before="200" w:after="100"/>' : '<w:spacing w:after="80"/>'}</w:pPr>`;
  const rPr = `<w:rPr>${isBold || isHeading ? '<w:b/>' : ''}${isHeading ? '<w:sz w:val="28"/>' : '<w:sz w:val="22"/>'}${rtl ? '<w:rtl/>' : ''}</w:rPr>`;
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function buildTableXml(sheet: ExcelSheetData): string {
  const rtlXml = sheet.rtl ? '<w:bidiVisual/>' : '';
  const borders = `
    <w:tblBorders>
      <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
      <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
      <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
      <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
      <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
      <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
    </w:tblBorders>`;

  const makeCell = (text: string, isHeader: boolean) => `
    <w:tc>
      <w:tcPr>${isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="E2E8F0"/>' : ''}</w:tcPr>
      ${buildParagraphXml(text, isHeader, false)}
    </w:tc>`;

  const headerRow = `<w:tr>${sheet.headers.map((h) => makeCell(h, true)).join('')}</w:tr>`;
  const bodyRows = sheet.rows
    .map((r) => `<w:tr>${r.map((c) => makeCell(c.raw, false)).join('')}</w:tr>`)
    .join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${rtlXml}${borders}</w:tblPr>${headerRow}${bodyRows}</w:tbl>`;
}

/**
 * Generates a real OOXML .docx file preserving paragraphs and extracted tables.
 */
export async function buildDocxBytes(
  title: string,
  paragraphsByPage: Map<number, string[]>,
  sheets: ExcelSheetData[]
): Promise<Uint8Array> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const bodyParts: string[] = [buildParagraphXml(title, true, true)];

  const pages = Array.from(paragraphsByPage.keys()).sort((a, b) => a - b);
  for (const pageNum of pages) {
    const lines = paragraphsByPage.get(pageNum) ?? [];
    const pageSheets = sheets.filter((s) => s.pageNumber === pageNum);
    if (pages.length > 1) {
      bodyParts.push(buildParagraphXml(`Page ${pageNum}`, true, false));
    }
    for (const line of lines) {
      bodyParts.push(buildParagraphXml(line, false, false));
    }
    for (const sheet of pageSheets) {
      bodyParts.push(buildTableXml(sheet));
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr/>
  </w:body>
</w:document>`;

  zip.file('word/document.xml', documentXml);

  const out = await zip.generateAsync({ type: 'uint8array' });
  return out;
}
