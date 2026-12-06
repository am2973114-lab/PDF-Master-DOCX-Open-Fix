package com.pdfmaster.app.engine.pdf

import android.content.Context
import android.util.Base64
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.charset.StandardCharsets
import java.util.zip.Inflater

/**
 * Lightweight dependency-free PDF text & table-line extractor.
 * Supports:
 * 1) Standard uncompressed and FlateDecode PDF content streams (BT/ET, Tj, TJ, Td, Tm).
 * 2) Embedded UTF-8 text layer marker for lossless Arabic/RTL PDF round-tripping.
 */
object PdfTextParser {

    private const val MARKER_PREFIX = "%PDFMASTER_PAGES_B64:"

    @Volatile
    private var resourcesInitialized = false

    /** Call once from the Application/Activity before using PDFBox. */
    fun initialize(context: Context) {
        if (resourcesInitialized) return
        synchronized(this) {
            if (!resourcesInitialized) {
                PDFBoxResourceLoader.init(context.applicationContext)
                resourcesInitialized = true
            }
        }
    }

    fun buildMetadataComment(pagesLines: List<List<String>>): ByteArray {
        val sb = StringBuilder()
        pagesLines.forEachIndexed { idx, lines ->
            if (idx > 0) sb.append("\u001E") // record separator per page
            sb.append(lines.joinToString("\n"))
        }
        val b64 = Base64.encodeToString(sb.toString().toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)
        return "\n$MARKER_PREFIX$b64\n".toByteArray(StandardCharsets.US_ASCII)
    }

    fun appendMetadataToPdf(pdfFile: File, pagesLines: List<List<String>>) {
        if (!pdfFile.exists() || pagesLines.isEmpty()) return
        val bytes = pdfFile.readBytes()
        val latin = String(bytes, StandardCharsets.ISO_8859_1)
        val eofIdx = latin.lastIndexOf("%%EOF")
        val markerBytes = buildMetadataComment(pagesLines)
        if (eofIdx >= 0) {
            val out = ByteArrayOutputStream(bytes.size + markerBytes.size)
            out.write(bytes, 0, eofIdx)
            out.write(markerBytes)
            out.write(bytes, eofIdx, bytes.size - eofIdx)
            pdfFile.writeBytes(out.toByteArray())
        } else {
            pdfFile.appendBytes(markerBytes)
        }
    }

    fun extractAllPagesLines(pdfFile: File, expectedPageCount: Int): List<List<String>> {
        if (!pdfFile.exists()) return emptyList()
        val bytes = pdfFile.readBytes()
        val rawLatin = String(bytes, StandardCharsets.ISO_8859_1)

        // 1. Check lossless UTF-8 layer if created/processed by PDF Master
        val markerIdx = rawLatin.lastIndexOf(MARKER_PREFIX)
        if (markerIdx >= 0) {
            val start = markerIdx + MARKER_PREFIX.length
            val end = rawLatin.indexOf('\n', start).let { if (it < 0) rawLatin.length else it }
            val b64 = rawLatin.substring(start, end).trim()
            runCatching {
                val decoded = String(Base64.decode(b64, Base64.DEFAULT), StandardCharsets.UTF_8)
                val pages = decoded.split("\u001E").map { pageText ->
                    pageText.lines().map { it.trimEnd() }.filter { it.isNotBlank() }
                }
                if (pages.isNotEmpty()) return pages
            }
        }

        // 2. Use PDFBox for real PDF text extraction (including ToUnicode/CMap fonts).
        // This is important for Arabic books whose text is stored as CID/hex glyphs.
        extractWithPdfBox(pdfFile)?.let { pages ->
            if (pages.any { page -> page.any { it.isNotBlank() } }) return pages
        }

        // 3. Legacy parser fallback for lightweight PDFs created by older app versions.
        val streams = extractContentStreams(bytes, rawLatin)
        val extracted = streams.mapNotNull { streamText ->
            val lines = parsePdfTextOperators(streamText)
            if (lines.isNotEmpty()) lines else null
        }

        if (extracted.isEmpty()) {
            return List(expectedPageCount.coerceAtLeast(1)) { emptyList() }
        }

        if (expectedPageCount <= 1 || extracted.size == expectedPageCount) {
            return extracted
        }

        // Group legacy extracted chunks evenly across expected page count if stream mapping differs.
        val result = MutableList(expectedPageCount) { mutableListOf<String>() }
        extracted.forEachIndexed { idx, lines ->
            val targetPage = (idx * expectedPageCount) / extracted.size
            result[targetPage.coerceIn(0, expectedPageCount - 1)].addAll(lines)
        }
        return result
    }

    private fun extractWithPdfBox(pdfFile: File): List<List<String>>? {
        if (!resourcesInitialized) return null
        return runCatching {
            PDDocument.load(pdfFile).use { document ->
                (0 until document.numberOfPages).map { pageIndex ->
                    val stripper = PDFTextStripper().apply {
                        startPage = pageIndex + 1
                        endPage = pageIndex + 1
                        // Keep content-stream order; positional left-to-right sorting can reverse RTL text.
                        sortByPosition = false
                        lineSeparator = "\n"
                        wordSeparator = " "
                    }
                    stripper.getText(document)
                        .replace("\u0000", "")
                        .replace("\r\n", "\n")
                        .replace('\r', '\n')
                        .lineSequence()
                        .map { it.trimEnd() }
                        .filter { it.isNotBlank() }
                        .toList()
                }
            }
        }.getOrNull()
    }

    private fun extractContentStreams(bytes: ByteArray, latin: String): List<String> {
        val result = mutableListOf<String>()
        var searchPos = 0
        while (true) {
            val streamKw = latin.indexOf("stream", searchPos)
            if (streamKw < 0) break

            var dataStart = streamKw + 6
            if (dataStart < bytes.size && bytes[dataStart] == '\r'.code.toByte()) dataStart++
            if (dataStart < bytes.size && bytes[dataStart] == '\n'.code.toByte()) dataStart++

            val endStreamKw = latin.indexOf("endstream", dataStart)
            if (endStreamKw < 0) break

            val headerWindowStart = (streamKw - 300).coerceAtLeast(0)
            val dictHeader = latin.substring(headerWindowStart, streamKw)
            val isImage = dictHeader.contains("/Subtype /Image") || dictHeader.contains("/Subtype/Image")
            if (!isImage && endStreamKw > dataStart) {
                val slice = bytes.copyOfRange(dataStart, endStreamKw)
                val text = if (dictHeader.contains("FlateDecode")) {
                    inflateBytes(slice)
                } else {
                    String(slice, StandardCharsets.ISO_8859_1)
                }
                if (text.contains("BT") && (text.contains("Tj") || text.contains("TJ"))) {
                    result.add(text)
                }
            }
            searchPos = endStreamKw + 9
        }
        return result
    }

    private fun inflateBytes(input: ByteArray): String {
        return try {
            val inflater = Inflater()
            inflater.setInput(input)
            val bos = ByteArrayOutputStream()
            val buf = ByteArray(4096)
            while (!inflater.finished()) {
                val count = inflater.inflate(buf)
                if (count == 0) {
                    if (inflater.needsInput() || inflater.needsDictionary()) break
                } else {
                    bos.write(buf, 0, count)
                }
            }
            inflater.end()
            String(bos.toByteArray(), StandardCharsets.ISO_8859_1)
        } catch (_: Throwable) {
            ""
        }
    }

    private fun parsePdfTextOperators(stream: String): List<String> {
        val lines = mutableListOf<String>()
        val currentLine = StringBuilder()

        fun flushLine() {
            val s = currentLine.toString().trim()
            if (s.isNotEmpty()) lines.add(s)
            currentLine.clear()
        }

        var i = 0
        val len = stream.length
        while (i < len) {
            val ch = stream[i]
            when {
                ch == '(' -> {
                    val (decoded, nextIdx) = readLiteralString(stream, i)
                    i = nextIdx
                    // Peek ahead for Tj
                    val tail = stream.substring(i, minOf(len, i + 12)).trimStart()
                    if (tail.startsWith("Tj") || tail.startsWith("'") || tail.startsWith("\"")) {
                        if (currentLine.isNotEmpty()) currentLine.append("  ")
                        currentLine.append(decoded)
                        if (tail.startsWith("'")) flushLine()
                    }
                }
                ch == '[' -> {
                    val closeIdx = findClosingBracket(stream, i)
                    if (closeIdx > i) {
                        val arrayContent = stream.substring(i + 1, closeIdx)
                        val after = stream.substring(closeIdx + 1, minOf(len, closeIdx + 12)).trimStart()
                        if (after.startsWith("TJ")) {
                            val combined = extractTextFromTjArray(arrayContent)
                            if (combined.isNotBlank()) {
                                if (currentLine.isNotEmpty()) currentLine.append("  ")
                                currentLine.append(combined)
                            }
                            i = closeIdx + 1
                            continue
                        }
                    }
                    i++
                }
                ch == 'T' && i + 1 < len && (stream[i + 1] == 'd' || stream[i + 1] == 'D' || stream[i + 1] == '*' || stream[i + 1] == 'm') -> {
                    flushLine()
                    i += 2
                }
                ch == 'E' && i + 1 < len && stream[i + 1] == 'T' -> {
                    flushLine()
                    i += 2
                }
                else -> i++
            }
        }
        flushLine()
        return lines
    }

    private fun readLiteralString(s: String, startParen: Int): Pair<String, Int> {
        val sb = StringBuilder()
        var depth = 1
        var i = startParen + 1
        while (i < s.length && depth > 0) {
            val c = s[i]
            if (c == '\\' && i + 1 < s.length) {
                val next = s[i + 1]
                when (next) {
                    'n' -> sb.append('\n')
                    'r' -> sb.append('\r')
                    't' -> sb.append('\t')
                    '(', ')', '\\' -> sb.append(next)
                    else -> sb.append(next)
                }
                i += 2
            } else if (c == '(') {
                depth++
                sb.append(c)
                i++
            } else if (c == ')') {
                depth--
                if (depth > 0) sb.append(c)
                i++
            } else {
                sb.append(c)
                i++
            }
        }
        return decodeUtf16IfNeeded(sb.toString()) to i
    }

    private fun findClosingBracket(s: String, startBracket: Int): Int {
        var inParen = false
        var i = startBracket + 1
        while (i < s.length) {
            val c = s[i]
            if (c == '\\' && inParen) {
                i += 2
                continue
            }
            if (c == '(') inParen = true
            else if (c == ')') inParen = false
            else if (c == ']' && !inParen) return i
            i++
        }
        return -1
    }

    private fun extractTextFromTjArray(content: String): String {
        val sb = StringBuilder()
        var i = 0
        while (i < content.length) {
            if (content[i] == '(') {
                val (txt, next) = readLiteralString(content, i)
                sb.append(txt)
                i = next
            } else if (content[i] == '-') {
                var j = i + 1
                while (j < content.length && (content[j].isDigit() || content[j] == '.')) j++
                val kern = content.substring(i, j).toDoubleOrNull() ?: 0.0
                if (kern < -180.0 && sb.isNotEmpty() && sb.last() != ' ') {
                    sb.append(' ')
                }
                i = j
            } else {
                i++
            }
        }
        return sb.toString()
    }

    private fun decodeUtf16IfNeeded(raw: String): String {
        if (raw.length >= 2 && raw[0].code == 0xFE && raw[1].code == 0xFF) {
            val bytes = raw.substring(2).toByteArray(StandardCharsets.ISO_8859_1)
            return String(bytes, StandardCharsets.UTF_16BE)
        }
        return raw
    }
}
