package com.pdfmaster.app.engine.excel

import com.pdfmaster.app.model.CellValueType
import com.pdfmaster.app.model.ExcelCell
import com.pdfmaster.app.model.ExcelSheetData

object TableExtractor {

    private val arabicRegex = Regex("[\\u0600-\\u06FF]")
    private val pctRegex = Regex("^(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*%$|^%\\s*(-?\\d[\\d,]*(?:\\.\\d+)?)$")
    private val currencyRegex = Regex(
        "^(?:([$€£¥])|([A-Z]{3})|(ر\\.س|د\\.إ|ج\\.م|د\\.ك|ر\\.ق))\\s*(-?\\d[\\d,]*(?:\\.\\d+)?)$|" +
            "^(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:([$€£¥])|([A-Z]{3})|(ر\\.س|د\\.إ|ج\\.م|د\\.ك|ر\\.ق))$"
    )
    private val dateRegex = Regex("^(\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{2,4})$")
    private val numberRegex = Regex("^-?\\d{1,3}(?:,\\d{3})*(?:\\.\\d+)?$|^-?\\d+(?:\\.\\d+)?$")

    fun hasArabic(text: String): Boolean = arabicRegex.containsMatchIn(text)

    fun classifyCell(rawInput: String): ExcelCell {
        val raw = rawInput.trim()
        if (raw.isEmpty()) return ExcelCell(raw = "")

        pctRegex.matchEntire(raw)?.let { m ->
            val numStr = (m.groupValues[1].ifEmpty { m.groupValues[2] }).replace(",", "")
            val num = numStr.toDoubleOrNull()
            if (num != null) {
                return ExcelCell(
                    raw = raw,
                    numericValue = num / 100.0,
                    type = CellValueType.PERCENTAGE,
                    numFmt = "0.0%"
                )
            }
        }

        currencyRegex.matchEntire(raw)?.let { m ->
            val symbol = m.groupValues[1].ifEmpty {
                m.groupValues[2].ifEmpty {
                    m.groupValues[3].ifEmpty {
                        m.groupValues[6].ifEmpty {
                            m.groupValues[7].ifEmpty { m.groupValues[8] }
                        }
                    }
                }
            }
            val numStr = (m.groupValues[4].ifEmpty { m.groupValues[5] }).replace(",", "")
            val num = numStr.toDoubleOrNull()
            if (num != null) {
                val fmt = if (symbol == "$" || symbol == "€" || symbol == "£") {
                    "$symbol#,##0.00"
                } else {
                    "#,##0.00 \"$symbol\""
                }
                return ExcelCell(
                    raw = raw,
                    numericValue = num,
                    type = CellValueType.CURRENCY,
                    currencySymbol = symbol,
                    numFmt = fmt
                )
            }
        }

        if (dateRegex.matches(raw)) {
            return ExcelCell(raw = raw, type = CellValueType.DATE)
        }

        if (numberRegex.matches(raw)) {
            if (raw.startsWith("0") && raw.length > 1 && !raw.contains(".")) {
                return ExcelCell(raw = raw, type = CellValueType.TEXT)
            }
            val num = raw.replace(",", "").toDoubleOrNull()
            if (num != null) {
                return ExcelCell(
                    raw = raw,
                    numericValue = num,
                    type = CellValueType.NUMBER,
                    numFmt = if (raw.contains(".")) "#,##0.00" else "#,##0"
                )
            }
        }

        return ExcelCell(raw = raw, type = CellValueType.TEXT)
    }

    /**
     * Parses structured delimiter-separated or whitespace-aligned lines from a page
     * into one or more organized ExcelSheetData tables.
     */
    fun extractTablesFromLines(
        lines: List<String>,
        pageNumber: Int
    ): List<ExcelSheetData> {
        val blocks = mutableListOf<MutableList<List<String>>>()
        var currentBlock = mutableListOf<List<String>>()

        for (line in lines) {
            val trimmed = line.trim()
            if (trimmed.isEmpty()) {
                if (currentBlock.size >= 2) {
                    blocks.add(currentBlock)
                }
                currentBlock = mutableListOf()
                continue
            }

            val cols = when {
                trimmed.contains("|") -> trimmed.split("|").map { it.trim() }.filter { it.isNotEmpty() }
                trimmed.contains("\t") -> trimmed.split("\t").map { it.trim() }
                trimmed.contains("  ") -> trimmed.split(Regex("\\s{2,}")).map { it.trim() }
                else -> emptyList()
            }

            if (cols.size >= 2) {
                currentBlock.add(cols)
            } else {
                if (currentBlock.size >= 2) {
                    blocks.add(currentBlock)
                }
                currentBlock = mutableListOf()
            }
        }
        if (currentBlock.size >= 2) {
            blocks.add(currentBlock)
        }

        return blocks.mapIndexed { idx, block ->
            val maxCols = block.maxOf { it.size }.coerceAtLeast(2)
            val isRtl = hasArabic(block.flatten().joinToString(" "))
            val rawHeaders = block.first()
            val headers = (0 until maxCols).map { c ->
                rawHeaders.getOrNull(c)?.ifBlank { null } ?: if (isRtl) "عمود ${c + 1}" else "Column ${c + 1}"
            }
            val rows = block.drop(1).map { row ->
                (0 until maxCols).map { c -> classifyCell(row.getOrNull(c).orEmpty()) }
            }
            val title = if (isRtl) {
                "جدول ص$pageNumber${if (idx > 0) " (${idx + 1})" else ""}"
            } else {
                "Page $pageNumber Table ${idx + 1}"
            }
            ExcelSheetData(
                id = "sheet-p$pageNumber-t$idx",
                name = title.take(31),
                rtl = isRtl,
                headers = headers,
                rows = rows,
                pageNumber = pageNumber
            )
        }
    }

    fun parsePageRange(input: String, maxPages: Int): List<Int> {
        if (maxPages < 1) return emptyList()
        val trimmed = input.trim()
        if (trimmed.isEmpty()) return (1..maxPages).toList()

        val result = sortedSetOf<Int>()
        val tokens = trimmed.split(Regex("[,،\\s]+")).filter { it.isNotEmpty() }
        for (tok in tokens) {
            val parts = tok.split("-")
            if (parts.size == 2) {
                val a = parts[0].toIntOrNull()
                val b = parts[1].toIntOrNull()
                if (a != null && b != null) {
                    val start = maxOf(1, minOf(a, b))
                    val end = minOf(maxPages, maxOf(a, b))
                    for (p in start..end) result.add(p)
                }
            } else {
                val p = tok.toIntOrNull()
                if (p != null && p in 1..maxPages) result.add(p)
            }
        }
        return result.toList()
    }
}
