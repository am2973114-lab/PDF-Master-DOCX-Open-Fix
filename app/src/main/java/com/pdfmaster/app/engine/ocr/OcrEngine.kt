package com.pdfmaster.app.engine.ocr

import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.engine.pdf.PdfEngine
import com.pdfmaster.app.engine.pdf.PdfTextParser
import com.pdfmaster.app.model.ExcelSheetData
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Conservative PDF/image table extraction.
 * Never creates sample rows when OCR has not recognized text.
 * PDF text-layer tables can be extracted locally. A scanned image without recognized
 * text returns no tables rather than exporting fabricated values.
 */
object OcrEngine {

    data class OcrPageResult(
        val sheets: List<ExcelSheetData>,
        val recognizedLines: List<String>
    )

    suspend fun analyzePdfPages(
        pdfFile: File,
        pageNumbers1Based: List<Int>,
        useOcrMode: Boolean,
        isArabicPreferred: Boolean,
        onStage: suspend (stage: String, percent: Int) -> Unit
    ): List<ExcelSheetData> = withContext(Dispatchers.IO) {
        val totalPages = PdfEngine.getPageCount(pdfFile).coerceAtLeast(1)
        val startMessage = when {
            useOcrMode && isArabicPreferred -> "فحص النص المتاح؛ OCR للصور يحتاج خدمة خارجية..."
            useOcrMode -> "Checking available text; image OCR needs an external service..."
            isArabicPreferred -> "قراءة النص واكتشاف الجداول الحقيقية..."
            else -> "Reading text and detecting real tables..."
        }
        onStage(startMessage, 18)
        val parsedLinesByPage = PdfTextParser.extractAllPagesLines(pdfFile, totalPages)
        val sheets = mutableListOf<ExcelSheetData>()

        pageNumbers1Based.forEachIndexed { idx, pageNum ->
            val pct = 25 + ((idx + 1) * 55 / pageNumbers1Based.size.coerceAtLeast(1))
            onStage(
                if (isArabicPreferred) "فحص الجداول في صفحة $pageNum..." else "Checking tables on page $pageNum...",
                pct
            )
            val pageLines = parsedLinesByPage.getOrNull(pageNum - 1).orEmpty()
            val directTables = TableExtractor.extractTablesFromLines(pageLines, pageNum)
            if (directTables.isNotEmpty()) sheets.addAll(directTables)
        }

        onStage(if (isArabicPreferred) "اكتمل فحص الصفحات" else "Page analysis complete", 88)
        sheets
    }

    suspend fun analyzeImageFile(
        imageFile: File,
        isArabicPreferred: Boolean
    ): OcrPageResult = withContext(Dispatchers.IO) {
        // No OCR text recognizer is bundled in the Android build yet. Returning an empty
        // result is intentional: fabricated placeholder cells would corrupt user documents.
        OcrPageResult(emptyList(), emptyList())
    }
}
