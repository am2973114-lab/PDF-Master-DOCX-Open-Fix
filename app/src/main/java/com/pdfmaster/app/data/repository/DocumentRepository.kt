package com.pdfmaster.app.data.repository

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.engine.excel.XlsxEngine
import com.pdfmaster.app.engine.pdf.PdfEngine
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.ExcelSheetData
import com.pdfmaster.app.model.ExcelWorkbookData
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class DocumentRepository(private val context: Context) {

    val docsDir: File = File(context.filesDir, "documents").apply { mkdirs() }
    val thumbsDir: File = File(context.filesDir, "thumbnails").apply { mkdirs() }
    val signaturesDir: File = File(context.filesDir, "signatures").apply { mkdirs() }
    private val indexFile: File = File(context.filesDir, "documents_index.json")

    suspend fun loadOrSeedDocuments(): List<DocumentItem> = withContext(Dispatchers.IO) {
        if (!indexFile.exists()) {
            val seeded = seedSampleDocuments()
            saveIndex(seeded)
            return@withContext seeded
        }
        val list = readIndex().filter { File(it.filePath).exists() }
        if (list.isEmpty()) {
            val seeded = seedSampleDocuments()
            saveIndex(seeded)
            return@withContext seeded
        }
        list
    }

    suspend fun saveIndex(items: List<DocumentItem>) = withContext(Dispatchers.IO) {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("id", item.id)
                    put("name", item.name)
                    put("kind", item.kind.name)
                    put("mimeType", item.mimeType)
                    put("filePath", item.filePath)
                    put("thumbnailPath", item.thumbnailPath ?: "")
                    put("sizeBytes", item.sizeBytes)
                    put("pageCount", item.pageCount)
                    put("updatedAt", item.updatedAt)
                    put("createdAt", item.createdAt)
                    put("isFavorite", item.isFavorite)
                    put("isConverted", item.isConverted)
                }
            )
        }
        indexFile.writeText(arr.toString())
    }

    private fun readIndex(): List<DocumentItem> {
        return runCatching {
            val arr = JSONArray(indexFile.readText())
            (0 until arr.length()).map { i ->
                val obj = arr.getJSONObject(i)
                DocumentItem(
                    id = obj.getString("id"),
                    name = obj.getString("name"),
                    kind = DocumentKind.valueOf(obj.getString("kind")),
                    mimeType = obj.getString("mimeType"),
                    filePath = obj.getString("filePath"),
                    thumbnailPath = obj.optString("thumbnailPath").takeIf { it.isNotBlank() },
                    sizeBytes = obj.getLong("sizeBytes"),
                    pageCount = obj.getInt("pageCount"),
                    updatedAt = obj.getLong("updatedAt"),
                    createdAt = obj.getLong("createdAt"),
                    isFavorite = obj.optBoolean("isFavorite", false),
                    isConverted = obj.optBoolean("isConverted", false)
                )
            }
        }.getOrDefault(emptyList())
    }

    private suspend fun seedSampleDocuments(): List<DocumentItem> {
        val now = System.currentTimeMillis()
        val items = mutableListOf<DocumentItem>()

        // 1. Arabic Invoice & Sales PDF (Multi-page with real tables)
        val arPdf = File(docsDir, "تقرير_المبيعات_2026.pdf")
        val arPages = listOf(
            "فاتورة المبيعات الشهرية - الربع الأول 2026" to listOf(
                listOf("رقم", "المنتج", "الكمية", "السعر", "الإجمالي"),
                listOf("101", "طابعة ليزر مكتبية", "3", "1,250.00 ر.س", "3,750.00 ر.س"),
                listOf("102", "حزمة ورق طباعة A4", "25", "28.50 ر.س", "712.50 ر.س"),
                listOf("103", "جهاز مسح ضوئي سريع", "2", "1,680.00 ر.س", "3,360.00 ر.س"),
                listOf("104", "حبر طابعة أسود أصلي", "8", "310.00 ر.س", "2,480.00 ر.س")
            ),
            "ملخص الأداء والضريبة المضافة" to listOf(
                listOf("البند", "النسبة", "المبلغ", "التاريخ"),
                listOf("إجمالي المبيعات", "100%", "10,302.50 ر.س", "2026-03-15"),
                listOf("ضريبة القيمة المضافة", "15%", "1,545.38 ر.س", "2026-03-15"),
                listOf("صافي الإيرادات", "85%", "8,757.12 ر.س", "2026-03-15")
            )
        )
        val arPageCount = PdfEngine.createStructuredReportPdf(arPdf, arPages)
        val arThumb = File(thumbsDir, "sample_ar.png")
        PdfEngine.generateThumbnail(arPdf, arThumb)
        items.add(
            DocumentItem(
                id = "seed-ar-pdf",
                name = arPdf.name,
                kind = DocumentKind.PDF,
                mimeType = "application/pdf",
                filePath = arPdf.absolutePath,
                thumbnailPath = arThumb.absolutePath,
                sizeBytes = arPdf.length(),
                pageCount = arPageCount,
                updatedAt = now - 600_000L,
                createdAt = now - 600_000L,
                isFavorite = true
            )
        )

        // 2. English Financial Ledger PDF
        val enPdf = File(docsDir, "Q1_Financial_Ledger_2026.pdf")
        val enPages = listOf(
            "Q1 2026 Departmental Expense Summary" to listOf(
                listOf("Code", "Department", "Budget", "Spent", "Utilization"),
                listOf("FIN-01", "Engineering", "$42,000.00", "$36,540.00", "87.0%"),
                listOf("FIN-02", "Marketing", "$18,500.00", "$14,800.00", "80.0%"),
                listOf("FIN-03", "Operations", "$24,000.00", "$21,120.00", "88.0%"),
                listOf("FIN-04", "Customer Support", "$15,000.00", "$11,250.00", "75.0%")
            )
        )
        val enPageCount = PdfEngine.createStructuredReportPdf(enPdf, enPages)
        val enThumb = File(thumbsDir, "sample_en.png")
        PdfEngine.generateThumbnail(enPdf, enThumb)
        items.add(
            DocumentItem(
                id = "seed-en-pdf",
                name = enPdf.name,
                kind = DocumentKind.PDF,
                mimeType = "application/pdf",
                filePath = enPdf.absolutePath,
                thumbnailPath = enThumb.absolutePath,
                sizeBytes = enPdf.length(),
                pageCount = enPageCount,
                updatedAt = now - 3_600_000L,
                createdAt = now - 3_600_000L
            )
        )

        // 3. Sample XLSX Workbook for Excel -> PDF
        val sampleXlsx = File(docsDir, "ميزانية_المشاريع_2026.xlsx")
        val wb = ExcelWorkbookData(
            fileName = sampleXlsx.name,
            sheets = listOf(
                ExcelSheetData(
                    id = "s-budget",
                    name = "الميزانية",
                    rtl = true,
                    headers = listOf("رقم المشروع", "اسم المشروع", "التكلفة", "نسبة الإنجاز"),
                    rows = listOf(
                        listOf("PRJ-1", "تطوير البوابة", "45,000 ر.س", "92.0%").map { TableExtractor.classifyCell(it) },
                        listOf("PRJ-2", "أرشفة المستندات", "18,500 ر.س", "76.5%").map { TableExtractor.classifyCell(it) },
                        listOf("PRJ-3", "منظومة التحليلات", "32,000 ر.س", "64.0%").map { TableExtractor.classifyCell(it) }
                    )
                )
            )
        )
        XlsxEngine.writeXlsx(wb, sampleXlsx)
        items.add(
            DocumentItem(
                id = "seed-xlsx",
                name = sampleXlsx.name,
                kind = DocumentKind.XLSX,
                mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filePath = sampleXlsx.absolutePath,
                sizeBytes = sampleXlsx.length(),
                pageCount = 1,
                updatedAt = now - 7_200_000L,
                createdAt = now - 7_200_000L
            )
        )

        return items
    }

    suspend fun importFromUri(uri: Uri): DocumentItem? = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val rawName = queryDisplayName(uri) ?: "imported_${System.currentTimeMillis()}.pdf"
        val mime = resolver.getType(uri).orEmpty()
        val ext = rawName.substringAfterLast('.', "").lowercase()
        val kind = when {
            ext == "xlsx" || mime.contains("spreadsheet") -> DocumentKind.XLSX
            ext == "docx" || mime.contains("wordprocessingml") -> DocumentKind.DOCX
            ext in listOf("png", "jpg", "jpeg", "webp") || mime.startsWith("image/") -> DocumentKind.IMAGE
            else -> DocumentKind.PDF
        }
        val destFile = uniqueFile(rawName)
        resolver.openInputStream(uri)?.use { input ->
            FileOutputStream(destFile).use { output ->
                input.copyTo(output)
            }
        } ?: return@withContext null

        registerFile(
            file = destFile,
            kind = kind,
            isConverted = false
        )
    }

    suspend fun registerFile(
        file: File,
        kind: DocumentKind,
        isConverted: Boolean
    ): DocumentItem = withContext(Dispatchers.IO) {
        val id = "doc-${System.currentTimeMillis()}-${(100..999).random()}"
        val pageCount = if (kind == DocumentKind.PDF) PdfEngine.getPageCount(file).coerceAtLeast(1) else 1
        var thumbPath: String? = null
        if (kind == DocumentKind.PDF) {
            val tf = File(thumbsDir, "$id.png")
            if (PdfEngine.generateThumbnail(file, tf)) {
                thumbPath = tf.absolutePath
            }
        } else if (kind == DocumentKind.IMAGE) {
            thumbPath = file.absolutePath
        }
        val mime = when (kind) {
            DocumentKind.PDF -> "application/pdf"
            DocumentKind.XLSX -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            DocumentKind.DOCX -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            DocumentKind.IMAGE -> "image/png"
        }
        val now = System.currentTimeMillis()
        DocumentItem(
            id = id,
            name = file.name,
            kind = kind,
            mimeType = mime,
            filePath = file.absolutePath,
            thumbnailPath = thumbPath,
            sizeBytes = file.length(),
            pageCount = pageCount,
            updatedAt = now,
            createdAt = now,
            isConverted = isConverted
        )
    }

    fun uniqueFile(desiredName: String): File {
        val clean = desiredName.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "document.pdf" }
        var candidate = File(docsDir, clean)
        if (!candidate.exists()) return candidate
        val base = clean.substringBeforeLast('.')
        val ext = clean.substringAfterLast('.', "")
        var idx = 2
        while (candidate.exists()) {
            val nextName = if (ext.isNotEmpty() && clean.contains('.')) "${base}_$idx.$ext" else "${clean}_$idx"
            candidate = File(docsDir, nextName)
            idx++
        }
        return candidate
    }

    suspend fun copyFileToSafUri(sourceFile: File, destUri: Uri): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            context.contentResolver.openOutputStream(destUri)?.use { out ->
                sourceFile.inputStream().use { inp -> inp.copyTo(out) }
            }
            true
        }.getOrDefault(false)
    }

    /**
     * Opens a document in an installed viewer/editor (Word, WPS Office, etc.).
     * ACTION_VIEW is intentionally separate from ACTION_SEND: office apps commonly
     * register DOCX as a viewable document but do not register as share targets.
     */
    fun buildOpenIntent(item: DocumentItem): Intent {
        val file = File(item.filePath)
        require(file.isFile) { "Document file does not exist: ${item.filePath}" }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val mime = when (item.kind) {
            DocumentKind.PDF -> "application/pdf"
            DocumentKind.XLSX -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            DocumentKind.DOCX -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            DocumentKind.IMAGE -> item.mimeType.ifBlank { "image/*" }
        }
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mime)
            clipData = ClipData.newUri(context.contentResolver, item.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    fun buildShareIntent(item: DocumentItem): Intent {
        val file = File(item.filePath)
        require(file.isFile) { "Document file does not exist: ${item.filePath}" }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        return Intent(Intent.ACTION_SEND).apply {
            type = item.mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newUri(context.contentResolver, item.name, uri)
            putExtra(Intent.EXTRA_SUBJECT, item.name)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        return runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) cursor.getString(idx) else null
                } else null
            }
        }.getOrNull()
    }
}
