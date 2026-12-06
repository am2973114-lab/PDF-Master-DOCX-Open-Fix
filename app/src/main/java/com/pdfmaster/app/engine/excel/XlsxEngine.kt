package com.pdfmaster.app.engine.excel

import android.util.Xml
import com.pdfmaster.app.model.CellValueType
import com.pdfmaster.app.model.ExcelCell
import com.pdfmaster.app.model.ExcelSheetData
import com.pdfmaster.app.model.ExcelWorkbookData
import org.xmlpull.v1.XmlPullParser
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/**
 * Dependency-free OOXML (.xlsx) writer & reader compatible with Microsoft Excel,
 * Google Sheets, LibreOffice, and Code Assist Android builds without Apache POI conflicts.
 */
object XlsxEngine {

    private fun escapeXml(s: String): String = s
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")
        .replace("'", "&apos;")

    private fun colIndexToLetter(index0: Int): String {
        val sb = StringBuilder()
        var n = index0
        while (n >= 0) {
            sb.append(('A' + (n % 26)))
            n = (n / 26) - 1
        }
        return sb.reverse().toString()
    }

    private fun sanitizeSheetName(raw: String, used: MutableSet<String>): String {
        val cleaned = raw.replace(Regex("[\\\\/?*\\[\\]:]"), " ").trim().ifEmpty { "Sheet" }.take(31)
        var candidate = cleaned
        var n = 2
        while (used.contains(candidate.lowercase())) {
            val suffix = " $n"
            candidate = cleaned.take(31 - suffix.length) + suffix
            n++
        }
        used.add(candidate.lowercase())
        return candidate
    }

    fun writeXlsx(workbook: ExcelWorkbookData, outputFile: File) {
        val sheets = workbook.sheets.ifEmpty {
            listOf(
                ExcelSheetData(
                    id = "s1",
                    name = "Sheet1",
                    rtl = false,
                    headers = listOf("Column 1"),
                    rows = listOf(listOf(ExcelCell("")))
                )
            )
        }

        val sharedStrings = mutableListOf<String>()
        val sharedMap = HashMap<String, Int>()
        fun internString(str: String): Int {
            return sharedMap.getOrPut(str) {
                val idx = sharedStrings.size
                sharedStrings.add(str)
                idx
            }
        }

        val usedNames = mutableSetOf<String>()
        val safeNames = sheets.map { sanitizeSheetName(it.name, usedNames) }

        ZipOutputStream(FileOutputStream(outputFile)).use { zip ->
            fun addEntry(path: String, xml: String) {
                zip.putNextEntry(ZipEntry(path))
                zip.write(xml.toByteArray(Charsets.UTF_8))
                zip.closeEntry()
            }

            // 1. [Content_Types].xml
            val sheetOverrides = sheets.indices.joinToString("\n") { i ->
                """  <Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>"""
            }
            addEntry(
                "[Content_Types].xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
$sheetOverrides
</Types>"""
            )

            // 2. _rels/.rels
            addEntry(
                "_rels/.rels",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"""
            )

            // 3. xl/_rels/workbook.xml.rels
            val wbRels = sheets.indices.joinToString("\n") { i ->
                """  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>"""
            }
            val stylesId = sheets.size + 1
            val stringsId = sheets.size + 2
            addEntry(
                "xl/_rels/workbook.xml.rels",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
$wbRels
  <Relationship Id="rId$stylesId" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId$stringsId" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>"""
            )

            // 4. xl/workbook.xml
            val sheetElements = safeNames.mapIndexed { i, name ->
                """    <sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>"""
            }.joinToString("\n")
            addEntry(
                "xl/workbook.xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
$sheetElements
  </sheets>
</workbook>"""
            )

            // 5. xl/styles.xml (style 0=normal, 1=bold header with border/fill, 2=bordered body, 3=number, 4=percent)
            addEntry(
                "xl/styles.xml",
                """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="10" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>"""
            )

            // 6. Worksheets
            sheets.forEachIndexed { sIdx, sheet ->
                val sb = StringBuilder()
                sb.append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>""")
                sb.append("""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""")
                sb.append("""<sheetViews><sheetView workbookViewId="0"${if (sheet.rtl) """ rightToLeft="1"""" else ""}/></sheetViews>""")
                sb.append("<cols>")
                sheet.headers.forEachIndexed { cIdx, h ->
                    val maxLen = maxOf(h.length, sheet.rows.maxOfOrNull { r -> r.getOrNull(cIdx)?.raw?.length ?: 0 } ?: 0)
                    val width = (maxLen + 5).coerceIn(12, 42)
                    sb.append("""<col min="${cIdx + 1}" max="${cIdx + 1}" width="$width" customWidth="1"/>""")
                }
                sb.append("</cols><sheetData>")

                // Header Row (r=1)
                sb.append("""<row r="1">""")
                sheet.headers.forEachIndexed { cIdx, header ->
                    val ref = "${colIndexToLetter(cIdx)}1"
                    val sId = internString(header)
                    sb.append("""<c r="$ref" t="s" s="1"><v>$sId</v></c>""")
                }
                sb.append("</row>")

                // Data Rows
                sheet.rows.forEachIndexed { rIdx, row ->
                    val excelRowNum = rIdx + 2
                    sb.append("""<row r="$excelRowNum">""")
                    sheet.headers.indices.forEach { cIdx ->
                        val cell = row.getOrNull(cIdx) ?: ExcelCell("")
                        val ref = "${colIndexToLetter(cIdx)}$excelRowNum"
                        val num = cell.numericValue
                        if (num != null && (cell.type == CellValueType.NUMBER || cell.type == CellValueType.PERCENTAGE)) {
                            val styleIdx = if (cell.type == CellValueType.PERCENTAGE) 4 else 3
                            sb.append("""<c r="$ref" s="$styleIdx"><v>$num</v></c>""")
                        } else {
                            val sId = internString(cell.raw)
                            sb.append("""<c r="$ref" t="s" s="2"><v>$sId</v></c>""")
                        }
                    }
                    sb.append("</row>")
                }

                sb.append("</sheetData></worksheet>")
                addEntry("xl/worksheets/sheet${sIdx + 1}.xml", sb.toString())
            }

            // 7. xl/sharedStrings.xml
            val ssSb = StringBuilder()
            ssSb.append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>""")
            ssSb.append("""<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.size}" uniqueCount="${sharedStrings.size}">""")
            for (str in sharedStrings) {
                ssSb.append("""<si><t xml:space="preserve">${escapeXml(str)}</t></si>""")
            }
            ssSb.append("</sst>")
            addEntry("xl/sharedStrings.xml", ssSb.toString())
        }
    }

    fun readXlsx(file: File): ExcelWorkbookData {
        val entries = HashMap<String, ByteArray>()
        ZipInputStream(FileInputStream(file)).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (!entry.isDirectory) {
                    entries[entry.name] = zis.readBytes()
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }

        val sharedStrings = entries["xl/sharedStrings.xml"]?.let { parseSharedStrings(it) } ?: emptyList()
        val sheetInfos = entries["xl/workbook.xml"]?.let { parseWorkbookSheetNames(it) }
            ?: listOf("Sheet1" to "xl/worksheets/sheet1.xml")

        val sheets = sheetInfos.mapIndexed { idx, (name, path) ->
            val xmlBytes = entries[path] ?: entries["xl/worksheets/sheet${idx + 1}.xml"]
            if (xmlBytes != null) {
                parseWorksheet(xmlBytes, name, sharedStrings, idx)
            } else {
                ExcelSheetData(
                    id = "s-$idx",
                    name = name,
                    rtl = TableExtractor.hasArabic(name),
                    headers = listOf("Column 1"),
                    rows = listOf(listOf(ExcelCell("")))
                )
            }
        }

        return ExcelWorkbookData(fileName = file.name, sheets = sheets)
    }

    private fun parseSharedStrings(bytes: ByteArray): List<String> {
        val list = mutableListOf<String>()
        val parser = Xml.newPullParser()
        parser.setInput(ByteArrayInputStream(bytes), "UTF-8")
        var inSi = false
        val current = StringBuilder()
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> {
                    if (parser.name == "si") {
                        inSi = true
                        current.clear()
                    } else if (inSi && parser.name == "t") {
                        current.append(parser.nextText())
                    }
                }
                XmlPullParser.END_TAG -> {
                    if (parser.name == "si" && inSi) {
                        list.add(current.toString())
                        inSi = false
                    }
                }
            }
            event = parser.next()
        }
        return list
    }

    private fun parseWorkbookSheetNames(bytes: ByteArray): List<Pair<String, String>> {
        val list = mutableListOf<Pair<String, String>>()
        val parser = Xml.newPullParser()
        parser.setInput(ByteArrayInputStream(bytes), "UTF-8")
        var idx = 1
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && parser.name == "sheet") {
                val name = parser.getAttributeValue(null, "name") ?: "Sheet$idx"
                list.add(name to "xl/worksheets/sheet$idx.xml")
                idx++
            }
            event = parser.next()
        }
        return list
    }

    private fun parseWorksheet(
        bytes: ByteArray,
        name: String,
        sharedStrings: List<String>,
        idx: Int
    ): ExcelSheetData {
        val rowsMap = sortedMapOf<Int, MutableMap<Int, String>>()
        var isRtl = false
        val parser = Xml.newPullParser()
        parser.setInput(ByteArrayInputStream(bytes), "UTF-8")
        var currentRow = 0
        var currentCol = 0
        var currentType = ""
        var event = parser.eventType

        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG) {
                when (parser.name) {
                    "sheetView" -> {
                        if (parser.getAttributeValue(null, "rightToLeft") == "1") isRtl = true
                    }
                    "row" -> {
                        currentRow = parser.getAttributeValue(null, "r")?.toIntOrNull() ?: (currentRow + 1)
                    }
                    "c" -> {
                        val ref = parser.getAttributeValue(null, "r") ?: ""
                        currentCol = colLettersToIndex(ref.takeWhile { it.isLetter() })
                        currentType = parser.getAttributeValue(null, "t") ?: ""
                    }
                    "v" -> {
                        val rawVal = parser.nextText()
                        val resolved = if (currentType == "s") {
                            sharedStrings.getOrNull(rawVal.toIntOrNull() ?: -1) ?: rawVal
                        } else {
                            rawVal
                        }
                        rowsMap.getOrPut(currentRow) { mutableMapOf() }[currentCol] = resolved
                    }
                    "t" -> {
                        val txt = parser.nextText()
                        rowsMap.getOrPut(currentRow) { mutableMapOf() }[currentCol] = txt
                    }
                }
            }
            event = parser.next()
        }

        val allRows = rowsMap.values.toList()
        val maxCols = (allRows.maxOfOrNull { (it.keys.maxOrNull() ?: 0) + 1 } ?: 1).coerceAtLeast(1)
        val firstRow = allRows.firstOrNull()
        val headers = (0 until maxCols).map { c ->
            firstRow?.get(c)?.takeIf { it.isNotBlank() } ?: "Col ${c + 1}"
        }
        val bodyRows = allRows.drop(1).map { rowMap ->
            (0 until maxCols).map { c -> TableExtractor.classifyCell(rowMap[c].orEmpty()) }
        }.ifEmpty { listOf(headers.map { ExcelCell("") }) }

        val hasAr = isRtl || TableExtractor.hasArabic(headers.joinToString(" "))
        return ExcelSheetData(
            id = "loaded-s-$idx",
            name = name,
            rtl = hasAr,
            headers = headers,
            rows = bodyRows
        )
    }

    private fun colLettersToIndex(letters: String): Int {
        if (letters.isEmpty()) return 0
        var res = 0
        for (ch in letters.uppercase()) {
            res = res * 26 + (ch - 'A' + 1)
        }
        return (res - 1).coerceAtLeast(0)
    }
}
