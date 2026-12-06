package com.pdfmaster.app.model

import androidx.compose.ui.graphics.Color

enum class DocumentKind {
    PDF,
    XLSX,
    DOCX,
    IMAGE
}

data class DocumentItem(
    val id: String,
    val name: String,
    val kind: DocumentKind,
    val mimeType: String,
    val filePath: String,
    val thumbnailPath: String? = null,
    val sizeBytes: Long,
    val pageCount: Int,
    val updatedAt: Long,
    val createdAt: Long,
    val isFavorite: Boolean = false,
    val isConverted: Boolean = false
)

enum class CellValueType {
    TEXT,
    NUMBER,
    CURRENCY,
    PERCENTAGE,
    DATE
}

data class ExcelCell(
    val raw: String,
    val numericValue: Double? = null,
    val type: CellValueType = CellValueType.TEXT,
    val currencySymbol: String = "",
    val numFmt: String? = null
)

data class ExcelSheetData(
    val id: String,
    val name: String,
    val rtl: Boolean,
    val headers: List<String>,
    val rows: List<List<ExcelCell>>,
    val pageNumber: Int = 1
)

data class ExcelWorkbookData(
    val fileName: String,
    val sheets: List<ExcelSheetData>,
    val sourceDocId: String? = null
)

enum class AnnotationType {
    TEXT,
    HIGHLIGHT,
    UNDERLINE,
    STRIKE,
    PEN,
    RECT,
    CIRCLE,
    ARROW,
    NOTE,
    SIGNATURE
}

data class NormalizedPoint(
    val x: Float,
    val y: Float
)

data class PdfAnnotation(
    val id: String,
    val pageNumber: Int,
    val type: AnnotationType,
    val x: Float,
    val y: Float,
    val width: Float,
    val height: Float,
    val colorArgb: Int,
    val text: String = "",
    val fontSize: Float = 16f,
    val bold: Boolean = false,
    val italic: Boolean = false,
    val underline: Boolean = false,
    val strokeWidth: Float = 4f,
    val points: List<NormalizedPoint> = emptyList(),
    val bitmapPath: String? = null
)

enum class PaperSizeOption(val label: String, val widthPt: Int, val heightPt: Int) {
    A4("A4", 595, 842),
    LETTER("Letter", 612, 792)
}

enum class PageOrientation {
    PORTRAIT,
    LANDSCAPE
}

enum class MarginSize(val pt: Int) {
    NARROW(24),
    NORMAL(40),
    WIDE(60)
}

enum class PdfToolMode {
    CREATE,
    MERGE,
    SPLIT,
    COMPRESS,
    ROTATE,
    EXTRACT,
    DELETE,
    REORDER,
    PDF_TO_WORD,
    PDF_TO_IMAGES
}

data class ConversionProgress(
    val isRunning: Boolean = false,
    val stageMessage: String = "",
    val percent: Int = 0
)

data class ConversionResult(
    val docId: String,
    val fileName: String,
    val kind: DocumentKind,
    val sizeBytes: Long,
    val summary: String,
    val workbook: ExcelWorkbookData? = null
)

val PrimaryBlue = Color(0xFF1D4ED8)
val ExcelGreen = Color(0xFF059669)
val PdfRed = Color(0xFFDC2626)
