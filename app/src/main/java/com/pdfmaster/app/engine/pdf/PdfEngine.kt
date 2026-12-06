package com.pdfmaster.app.engine.pdf

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.LruCache
import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.model.AnnotationType
import com.pdfmaster.app.model.ExcelWorkbookData
import com.pdfmaster.app.model.MarginSize
import com.pdfmaster.app.model.PageOrientation
import com.pdfmaster.app.model.PaperSizeOption
import com.pdfmaster.app.model.PdfAnnotation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

object PdfEngine {

    private val bitmapCache = object : LruCache<String, Bitmap>(16) {
        override fun entryRemoved(evicted: Boolean, key: String?, oldValue: Bitmap?, newValue: Bitmap?) {
            // Do not immediately recycle if actively composed; GC handles safely on modern Android
        }
    }

    fun clearCacheForFile(filePath: String) {
        val keys = bitmapCache.snapshot().keys.filter { it.startsWith("$filePath#") }
        keys.forEach { bitmapCache.remove(it) }
    }

    suspend fun getPageCount(pdfFile: File): Int = withContext(Dispatchers.IO) {
        if (!pdfFile.exists()) return@withContext 0
        runCatching {
            ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { renderer ->
                    renderer.pageCount
                }
            }
        }.getOrDefault(0)
    }

    suspend fun renderPageBitmap(
        pdfFile: File,
        pageIndex0: Int,
        targetWidthPx: Int = 1080,
        rotationDeg: Int = 0
    ): Bitmap? = withContext(Dispatchers.IO) {
        val cacheKey = "${pdfFile.absolutePath}#${pdfFile.lastModified()}#$pageIndex0#$targetWidthPx#$rotationDeg"
        bitmapCache.get(cacheKey)?.let { cached ->
            if (!cached.isRecycled) return@withContext cached
        }
        if (!pdfFile.exists()) return@withContext null

        runCatching {
            ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { renderer ->
                    if (pageIndex0 !in 0 until renderer.pageCount) return@withContext null
                    val page = renderer.openPage(pageIndex0)
                    val ratio = page.height.toFloat() / page.width.coerceAtLeast(1).toFloat()
                    val w = targetWidthPx.coerceAtLeast(240)
                    val h = (w * ratio).toInt().coerceAtLeast(240)
                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    val canvas = Canvas(bmp)
                    canvas.drawColor(Color.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    page.close()

                    val finalBmp = if (rotationDeg % 360 != 0) {
                        val m = Matrix().apply { postRotate((rotationDeg % 360).toFloat()) }
                        Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true).also {
                            if (it != bmp) bmp.recycle()
                        }
                    } else {
                        bmp
                    }
                    bitmapCache.put(cacheKey, finalBmp)
                    finalBmp
                }
            }
        }.getOrNull()
    }

    suspend fun generateThumbnail(pdfFile: File, thumbFile: File): Boolean = withContext(Dispatchers.IO) {
        val bmp = renderPageBitmap(pdfFile, pageIndex0 = 0, targetWidthPx = 320) ?: return@withContext false
        runCatching {
            FileOutputStream(thumbFile).use { fos ->
                bmp.compress(Bitmap.CompressFormat.PNG, 88, fos)
            }
            true
        }.getOrDefault(false)
    }

    suspend fun createPdfFromText(
        title: String,
        bodyText: String,
        outputFile: File,
        pageWidth: Int = 595,
        pageHeight: Int = 842
    ): Int = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        val isRtl = TableExtractor.hasArabic("$title\n$bodyText")
        val margin = 44f
        val contentWidth = (pageWidth - margin * 2).toInt()
        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 18f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val bodyPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 12.5f
        }

        val allLines = bodyText.lines()
        val chunks = allLines.chunked(26).ifEmpty { listOf(listOf(" ")) }
        val metaPages = mutableListOf<List<String>>()

        chunks.forEachIndexed { idx, linesChunk ->
            val pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, idx + 1).create()
            val page = doc.startPage(pageInfo)
            val canvas = page.canvas
            canvas.drawColor(Color.WHITE)

            var y = margin
            if (idx == 0 && title.isNotBlank()) {
                val titleLayout = StaticLayout.Builder
                    .obtain(title, 0, title.length, titlePaint, contentWidth)
                    .setAlignment(if (isRtl) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
                    .build()
                canvas.save()
                canvas.translate(margin, y)
                titleLayout.draw(canvas)
                canvas.restore()
                y += titleLayout.height + 16f
            }

            val chunkStr = linesChunk.joinToString("\n")
            val bodyLayout = StaticLayout.Builder
                .obtain(chunkStr, 0, chunkStr.length, bodyPaint, contentWidth)
                .setAlignment(if (isRtl) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(4f, 1.15f)
                .build()
            canvas.save()
            canvas.translate(margin, y)
            bodyLayout.draw(canvas)
            canvas.restore()

            doc.finishPage(page)
            metaPages.add(if (idx == 0) listOf(title) + linesChunk else linesChunk)
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        PdfTextParser.appendMetadataToPdf(outputFile, metaPages)
        clearCacheForFile(outputFile.absolutePath)
        chunks.size
    }

    suspend fun createStructuredReportPdf(
        outputFile: File,
        pages: List<Pair<String, List<List<String>>>>
    ): Int = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        val pageW = 595
        val pageH = 842
        val margin = 36f
        val tableWidth = pageW - margin * 2
        val metaPages = mutableListOf<List<String>>()

        pages.forEachIndexed { pIdx, (heading, tableRows) ->
            val pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, pIdx + 1).create()
            val page = doc.startPage(pageInfo)
            val canvas = page.canvas
            canvas.drawColor(Color.WHITE)

            val isRtl = TableExtractor.hasArabic(heading + tableRows.flatten().joinToString(" "))
            val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#1D4ED8")
                textSize = 16f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val headerFill = Paint().apply { color = Color.parseColor("#1D4ED8") }
            val altFill = Paint().apply { color = Color.parseColor("#F8FAFC") }
            val borderPaint = Paint().apply {
                color = Color.parseColor("#CBD5E1")
                style = Paint.Style.STROKE
                strokeWidth = 1f
            }
            val headerTextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                textSize = 10.5f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val cellTextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#0F172A")
                textSize = 10f
            }

            val titleLayout = StaticLayout.Builder
                .obtain(heading, 0, heading.length, titlePaint, tableWidth.toInt())
                .setAlignment(if (isRtl) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
                .build()
            canvas.save()
            canvas.translate(margin, margin)
            titleLayout.draw(canvas)
            canvas.restore()

            var y = margin + titleLayout.height + 16f
            val colCount = (tableRows.maxOfOrNull { it.size } ?: 1).coerceAtLeast(1)
            val colW = tableWidth / colCount
            val rowH = 30f

            val pageTextLines = mutableListOf(heading)
            tableRows.forEachIndexed { rIdx, rawRow ->
                val displayRow = if (isRtl) rawRow.reversed() else rawRow
                pageTextLines.add(rawRow.joinToString(" | "))
                if (rIdx % 2 == 1 && rIdx > 0) {
                    canvas.drawRect(margin, y, margin + tableWidth, y + rowH, altFill)
                } else if (rIdx == 0) {
                    canvas.drawRect(margin, y, margin + tableWidth, y + rowH, headerFill)
                }

                for (c in 0 until colCount) {
                    val left = margin + c * colW
                    canvas.drawRect(left, y, left + colW, y + rowH, borderPaint)
                    val txt = displayRow.getOrNull(c).orEmpty()
                    val paint = if (rIdx == 0) headerTextPaint else cellTextPaint
                    val layout = StaticLayout.Builder
                        .obtain(txt, 0, txt.length, paint, (colW - 8).toInt().coerceAtLeast(16))
                        .setAlignment(Layout.Alignment.ALIGN_CENTER)
                        .build()
                    canvas.save()
                    canvas.translate(left + 4f, y + ((rowH - layout.height) / 2f).coerceAtLeast(2f))
                    layout.draw(canvas)
                    canvas.restore()
                }
                y += rowH
            }

            doc.finishPage(page)
            metaPages.add(pageTextLines)
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        PdfTextParser.appendMetadataToPdf(outputFile, metaPages)
        clearCacheForFile(outputFile.absolutePath)
        pages.size
    }

    suspend fun mergePdfs(inputFiles: List<File>, outputFile: File): Int = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        var outPageNum = 1
        val mergedMeta = mutableListOf<List<String>>()

        for (file in inputFiles) {
            if (!file.exists()) continue
            val count = getPageCount(file)
            val fileMeta = PdfTextParser.extractAllPagesLines(file, count)
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                PdfRenderer(pfd).use { renderer ->
                    for (i in 0 until renderer.pageCount) {
                        val srcPage = renderer.openPage(i)
                        val w = srcPage.width.coerceAtLeast(100)
                        val h = srcPage.height.coerceAtLeast(100)
                        val bmp = Bitmap.createBitmap(w * 2, h * 2, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        srcPage.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                        srcPage.close()

                        val outInfo = PdfDocument.PageInfo.Builder(w, h, outPageNum++).create()
                        val outPage = doc.startPage(outInfo)
                        outPage.canvas.drawBitmap(bmp, null, RectF(0f, 0f, w.toFloat(), h.toFloat()), null)
                        doc.finishPage(outPage)
                        bmp.recycle()

                        mergedMeta.add(fileMeta.getOrNull(i) ?: emptyList())
                    }
                }
            }
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        if (mergedMeta.any { it.isNotEmpty() }) {
            PdfTextParser.appendMetadataToPdf(outputFile, mergedMeta)
        }
        clearCacheForFile(outputFile.absolutePath)
        outPageNum - 1
    }

    suspend fun extractOrReorderPages(
        inputFile: File,
        pageNumbers1Based: List<Int>,
        outputFile: File,
        rotationsDegByPage: Map<Int, Int> = emptyMap(),
        renderScale: Float = 2f
    ): Int = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        val total = getPageCount(inputFile)
        val existingMeta = PdfTextParser.extractAllPagesLines(inputFile, total)
        val outMeta = mutableListOf<List<String>>()
        var outPageIdx = 1

        ParcelFileDescriptor.open(inputFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
            PdfRenderer(pfd).use { renderer ->
                for (p1 in pageNumbers1Based) {
                    val idx0 = p1 - 1
                    if (idx0 !in 0 until renderer.pageCount) continue
                    val src = renderer.openPage(idx0)
                    val rot = ((rotationsDegByPage[p1] ?: 0) % 360 + 360) % 360
                    val swap = rot == 90 || rot == 270
                    val targetW = if (swap) src.height else src.width
                    val targetH = if (swap) src.width else src.height

                    val bmpW = (src.width * renderScale).toInt().coerceAtLeast(100)
                    val bmpH = (src.height * renderScale).toInt().coerceAtLeast(100)
                    val bmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(Color.WHITE)
                    src.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                    src.close()

                    val finalBmp = if (rot != 0) {
                        val m = Matrix().apply { postRotate(rot.toFloat()) }
                        Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true).also {
                            if (it != bmp) bmp.recycle()
                        }
                    } else bmp

                    val pageInfo = PdfDocument.PageInfo.Builder(targetW, targetH, outPageIdx++).create()
                    val outPage = doc.startPage(pageInfo)
                    outPage.canvas.drawBitmap(
                        finalBmp,
                        null,
                        RectF(0f, 0f, targetW.toFloat(), targetH.toFloat()),
                        Paint(Paint.FILTER_BITMAP_FLAG)
                    )
                    doc.finishPage(outPage)
                    finalBmp.recycle()

                    outMeta.add(existingMeta.getOrNull(idx0) ?: emptyList())
                }
            }
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        if (outMeta.any { it.isNotEmpty() }) {
            PdfTextParser.appendMetadataToPdf(outputFile, outMeta)
        }
        clearCacheForFile(outputFile.absolutePath)
        outPageIdx - 1
    }

    suspend fun applyAnnotationsToPdf(
        inputFile: File,
        annotations: List<PdfAnnotation>,
        outputFile: File
    ): Int = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        val total = getPageCount(inputFile)
        val existingMeta = PdfTextParser.extractAllPagesLines(inputFile, total)
        val grouped = annotations.groupBy { it.pageNumber }
        var outCount = 0

        ParcelFileDescriptor.open(inputFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
            PdfRenderer(pfd).use { renderer ->
                for (i in 0 until renderer.pageCount) {
                    val pageNum = i + 1
                    val src = renderer.openPage(i)
                    val w = src.width.coerceAtLeast(100)
                    val h = src.height.coerceAtLeast(100)
                    val bmp = Bitmap.createBitmap(w * 2, h * 2, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(Color.WHITE)
                    src.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                    src.close()

                    val pageInfo = PdfDocument.PageInfo.Builder(w, h, pageNum).create()
                    val outPage = doc.startPage(pageInfo)
                    val canvas = outPage.canvas
                    canvas.drawBitmap(bmp, null, RectF(0f, 0f, w.toFloat(), h.toFloat()), null)
                    bmp.recycle()

                    grouped[pageNum]?.forEach { ann ->
                        drawAnnotationOnCanvas(canvas, ann, w.toFloat(), h.toFloat())
                    }
                    doc.finishPage(outPage)
                    outCount++
                }
            }
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        if (existingMeta.any { it.isNotEmpty() }) {
            PdfTextParser.appendMetadataToPdf(outputFile, existingMeta)
        }
        clearCacheForFile(outputFile.absolutePath)
        outCount
    }

    private fun drawAnnotationOnCanvas(canvas: Canvas, ann: PdfAnnotation, pageW: Float, pageH: Float) {
        val px = ann.x * pageW
        val py = ann.y * pageH
        val pw = ann.width * pageW
        val ph = ann.height * pageH

        when (ann.type) {
            AnnotationType.HIGHLIGHT -> {
                val p = Paint().apply {
                    color = (ann.colorArgb and 0x00FFFFFF) or 0x66000000
                    style = Paint.Style.FILL
                }
                canvas.drawRect(px, py, px + pw, py + ph, p)
            }
            AnnotationType.UNDERLINE -> {
                val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    strokeWidth = ann.strokeWidth.coerceAtLeast(2f)
                }
                canvas.drawLine(px, py + ph, px + pw, py + ph, p)
            }
            AnnotationType.STRIKE -> {
                val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    strokeWidth = ann.strokeWidth.coerceAtLeast(2f)
                }
                canvas.drawLine(px, py + ph / 2f, px + pw, py + ph / 2f, p)
            }
            AnnotationType.RECT -> {
                val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    style = Paint.Style.STROKE
                    strokeWidth = ann.strokeWidth
                }
                canvas.drawRect(px, py, px + pw, py + ph, p)
            }
            AnnotationType.CIRCLE -> {
                val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    style = Paint.Style.STROKE
                    strokeWidth = ann.strokeWidth
                }
                canvas.drawOval(RectF(px, py, px + pw, py + ph), p)
            }
            AnnotationType.ARROW -> {
                val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    style = Paint.Style.STROKE
                    strokeWidth = ann.strokeWidth
                    strokeCap = Paint.Cap.ROUND
                }
                val x2 = px + pw
                val y2 = py + ph
                canvas.drawLine(px, py, x2, y2, p)
                val angle = atan2((y2 - py).toDouble(), (x2 - px).toDouble())
                val headLen = 14f
                canvas.drawLine(
                    x2, y2,
                    (x2 - headLen * cos(angle - Math.PI / 6)).toFloat(),
                    (y2 - headLen * sin(angle - Math.PI / 6)).toFloat(),
                    p
                )
                canvas.drawLine(
                    x2, y2,
                    (x2 - headLen * cos(angle + Math.PI / 6)).toFloat(),
                    (y2 - headLen * sin(angle + Math.PI / 6)).toFloat(),
                    p
                )
            }
            AnnotationType.PEN -> {
                if (ann.points.size >= 2) {
                    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = ann.colorArgb
                        style = Paint.Style.STROKE
                        strokeWidth = ann.strokeWidth
                        strokeCap = Paint.Cap.ROUND
                        strokeJoin = Paint.Join.ROUND
                    }
                    val path = Path()
                    ann.points.forEachIndexed { idx, pt ->
                        if (idx == 0) path.moveTo(pt.x * pageW, pt.y * pageH)
                        else path.lineTo(pt.x * pageW, pt.y * pageH)
                    }
                    canvas.drawPath(path, p)
                }
            }
            AnnotationType.TEXT, AnnotationType.NOTE -> {
                if (ann.type == AnnotationType.NOTE) {
                    val bg = Paint().apply { color = Color.parseColor("#FEF08A") }
                    val border = Paint().apply {
                        color = Color.parseColor("#EAB308")
                        style = Paint.Style.STROKE
                        strokeWidth = 1.5f
                    }
                    val rect = RectF(px, py, px + pw.coerceAtLeast(110f), py + ph.coerceAtLeast(52f))
                    canvas.drawRoundRect(rect, 8f, 8f, bg)
                    canvas.drawRoundRect(rect, 8f, 8f, border)
                }
                val styleInt = when {
                    ann.bold && ann.italic -> Typeface.BOLD_ITALIC
                    ann.bold -> Typeface.BOLD
                    ann.italic -> Typeface.ITALIC
                    else -> Typeface.NORMAL
                }
                val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ann.colorArgb
                    textSize = ann.fontSize
                    isUnderlineText = ann.underline
                    typeface = Typeface.create(Typeface.DEFAULT, styleInt)
                }
                val txt = ann.text.ifBlank { "Note" }
                val layoutW = pw.coerceAtLeast(120f).toInt()
                val layout = StaticLayout.Builder.obtain(txt, 0, txt.length, tp, layoutW)
                    .setAlignment(if (TableExtractor.hasArabic(txt)) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
                    .build()
                canvas.save()
                canvas.translate(px + if (ann.type == AnnotationType.NOTE) 6f else 0f, py + if (ann.type == AnnotationType.NOTE) 6f else 0f)
                layout.draw(canvas)
                canvas.restore()
            }
            AnnotationType.SIGNATURE -> {
                ann.bitmapPath?.let { path ->
                    val sigBmp = BitmapFactory.decodeFile(path)
                    if (sigBmp != null) {
                        canvas.drawBitmap(sigBmp, null, RectF(px, py, px + pw, py + ph), Paint(Paint.FILTER_BITMAP_FLAG))
                        sigBmp.recycle()
                    }
                }
            }
        }
    }

    suspend fun pdfToImages(pdfFile: File, outputDir: File, baseName: String): List<File> = withContext(Dispatchers.IO) {
        if (!outputDir.exists()) outputDir.mkdirs()
        val files = mutableListOf<File>()
        ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
            PdfRenderer(pfd).use { renderer ->
                for (i in 0 until renderer.pageCount) {
                    val page = renderer.openPage(i)
                    val w = (page.width * 2).coerceAtLeast(600)
                    val h = (page.height * 2).coerceAtLeast(800)
                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(Color.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    page.close()

                    val outFile = File(outputDir, "${baseName}_page_${i + 1}.png")
                    FileOutputStream(outFile).use { fos ->
                        bmp.compress(Bitmap.CompressFormat.PNG, 95, fos)
                    }
                    bmp.recycle()
                    files.add(outFile)
                }
            }
        }
        files
    }

    suspend fun excelToPdf(
        workbook: ExcelWorkbookData,
        selectedSheetIndices: List<Int>,
        paperSize: PaperSizeOption,
        orientation: PageOrientation,
        margin: MarginSize,
        outputFile: File
    ): Int = withContext(Dispatchers.IO) {
        val pageW = if (orientation == PageOrientation.PORTRAIT) paperSize.widthPt else paperSize.heightPt
        val pageH = if (orientation == PageOrientation.PORTRAIT) paperSize.heightPt else paperSize.widthPt
        val m = margin.pt.toFloat()
        val contentW = pageW - m * 2
        val doc = PdfDocument()
        var pageNumber = 1
        val metaPages = mutableListOf<List<String>>()

        val sheets = selectedSheetIndices.mapNotNull { workbook.sheets.getOrNull(it) }
            .ifEmpty { workbook.sheets }

        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0F172A")
            textSize = 15f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val headerFill = Paint().apply { color = Color.parseColor("#059669") }
        val altFill = Paint().apply { color = Color.parseColor("#F1F5F9") }
        val borderPaint = Paint().apply {
            color = Color.parseColor("#CBD5E1")
            style = Paint.Style.STROKE
            strokeWidth = 0.8f
        }
        val headerTextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 9.5f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val cellTextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1E293B")
            textSize = 9.2f
        }

        for (sheet in sheets) {
            val colCount = sheet.headers.size.coerceAtLeast(1)
            val colW = contentW / colCount
            val rowH = 26f
            val rowsPerPage = ((pageH - m * 2 - 48f) / rowH).toInt().coerceAtLeast(5)
            val rowChunks = sheet.rows.chunked(rowsPerPage).ifEmpty { listOf(emptyList()) }

            for (chunk in rowChunks) {
                val info = PdfDocument.PageInfo.Builder(pageW, pageH, pageNumber++).create()
                val page = doc.startPage(info)
                val canvas = page.canvas
                canvas.drawColor(Color.WHITE)

                val heading = "${workbook.fileName} - ${sheet.name}"
                val titleLayout = StaticLayout.Builder
                    .obtain(heading, 0, heading.length, titlePaint, contentW.toInt())
                    .setAlignment(if (sheet.rtl) Layout.Alignment.ALIGN_OPPOSITE else Layout.Alignment.ALIGN_NORMAL)
                    .build()
                canvas.save()
                canvas.translate(m, m)
                titleLayout.draw(canvas)
                canvas.restore()

                var y = m + titleLayout.height + 12f
                val metaLines = mutableListOf(heading, sheet.headers.joinToString(" | "))

                // Header row
                val displayHeaders = if (sheet.rtl) sheet.headers.reversed() else sheet.headers
                canvas.drawRect(m, y, m + contentW, y + rowH, headerFill)
                for (c in 0 until colCount) {
                    val left = m + c * colW
                    canvas.drawRect(left, y, left + colW, y + rowH, borderPaint)
                    val hTxt = displayHeaders.getOrNull(c).orEmpty()
                    val hl = StaticLayout.Builder
                        .obtain(hTxt, 0, hTxt.length, headerTextPaint, (colW - 6).toInt().coerceAtLeast(12))
                        .setAlignment(Layout.Alignment.ALIGN_CENTER)
                        .build()
                    canvas.save()
                    canvas.translate(left + 3f, y + ((rowH - hl.height) / 2f).coerceAtLeast(2f))
                    hl.draw(canvas)
                    canvas.restore()
                }
                y += rowH

                // Data rows
                chunk.forEachIndexed { rIdx, row ->
                    metaLines.add(row.joinToString(" | ") { it.raw })
                    if (rIdx % 2 == 1) {
                        canvas.drawRect(m, y, m + contentW, y + rowH, altFill)
                    }
                    val displayRow = if (sheet.rtl) row.reversed() else row
                    for (c in 0 until colCount) {
                        val left = m + c * colW
                        canvas.drawRect(left, y, left + colW, y + rowH, borderPaint)
                        val txt = displayRow.getOrNull(c)?.raw.orEmpty()
                        val cl = StaticLayout.Builder
                            .obtain(txt, 0, txt.length, cellTextPaint, (colW - 6).toInt().coerceAtLeast(12))
                            .setAlignment(Layout.Alignment.ALIGN_CENTER)
                            .build()
                        canvas.save()
                        canvas.translate(left + 3f, y + ((rowH - cl.height) / 2f).coerceAtLeast(2f))
                        cl.draw(canvas)
                        canvas.restore()
                    }
                    y += rowH
                }

                doc.finishPage(page)
                metaPages.add(metaLines)
            }
        }

        FileOutputStream(outputFile).use { doc.writeTo(it) }
        doc.close()
        PdfTextParser.appendMetadataToPdf(outputFile, metaPages)
        clearCacheForFile(outputFile.absolutePath)
        pageNumber - 1
    }
}
