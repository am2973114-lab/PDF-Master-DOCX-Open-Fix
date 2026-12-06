package com.pdfmaster.app.engine.word

import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.model.ExcelSheetData
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

object DocxEngine {

    private fun escapeXml(s: String): String = s
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")
        .replace("'", "&apos;")

    private fun paragraphXml(text: String, bold: Boolean = false): String {
        val rtl = TableExtractor.hasArabic(text)
        val pPr = "<w:pPr>${if (rtl) "<w:bidi/>" else ""}</w:pPr>"
        val rPr = "<w:rPr>${if (bold) "<w:b/>" else ""}${if (rtl) "<w:rtl/>" else ""}</w:rPr>"
        return "<w:p>$pPr<w:r>$rPr<w:t xml:space=\"preserve\">${escapeXml(text)}</w:t></w:r></w:p>"
    }

    /**
     * Writes selected PDF pages as editable Word paragraphs and inserts a page break
     * between source pages. This is a text-first conversion; complex original PDF layout
     * may need adjustment in Word after export.
     */
    fun writeDocxFromPages(title: String, pages: List<List<String>>, outputFile: File) {
        ZipOutputStream(FileOutputStream(outputFile)).use { zip ->
            fun add(path: String, content: String) {
                zip.putNextEntry(ZipEntry(path))
                zip.write(content.toByteArray(Charsets.UTF_8))
                zip.closeEntry()
            }

            add(
                "[Content_Types].xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
            )

            add(
                "_rels/.rels",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""
            )

            val body = StringBuilder()
            body.append(paragraphXml(title, bold = true))
            pages.forEachIndexed { pageIndex, lines ->
                if (pageIndex > 0) {
                    body.append("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>")
                }
                lines.filter { it.isNotBlank() }.forEach { line ->
                    body.append(paragraphXml(line))
                }
            }

            add(
                "word/document.xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>$body<w:sectPr/></w:body>
</w:document>"""
            )
        }
    }

    fun writeDocx(title: String, lines: List<String>, tables: List<ExcelSheetData>, outputFile: File) {
        ZipOutputStream(FileOutputStream(outputFile)).use { zip ->
            fun add(path: String, content: String) {
                zip.putNextEntry(ZipEntry(path))
                zip.write(content.toByteArray(Charsets.UTF_8))
                zip.closeEntry()
            }

            add(
                "[Content_Types].xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
            )

            add(
                "_rels/.rels",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""
            )

            val body = StringBuilder()
            body.append(paragraphXml(title, bold = true))
            for (line in lines) {
                if (line.isNotBlank()) body.append(paragraphXml(line))
            }
            for (sheet in tables) {
                body.append("<w:tbl><w:tblPr><w:tblW w:w=\"5000\" w:type=\"pct\"/>${if (sheet.rtl) "<w:bidiVisual/>" else ""}</w:tblPr>")
                body.append("<w:tr>")
                for (h in sheet.headers) {
                    body.append("<w:tc>${paragraphXml(h, bold = true)}</w:tc>")
                }
                body.append("</w:tr>")
                for (row in sheet.rows) {
                    body.append("<w:tr>")
                    for (cell in row) {
                        body.append("<w:tc>${paragraphXml(cell.raw)}</w:tc>")
                    }
                    body.append("</w:tr>")
                }
                body.append("</w:tbl>")
            }

            add(
                "word/document.xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>$body<w:sectPr/></w:body>
</w:document>"""
            )
        }
    }
}
