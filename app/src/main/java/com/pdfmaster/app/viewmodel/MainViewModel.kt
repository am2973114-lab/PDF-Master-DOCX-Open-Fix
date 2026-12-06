package com.pdfmaster.app.viewmodel

import android.app.Application
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.pdfmaster.app.data.repository.DocumentRepository
import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.engine.excel.XlsxEngine
import com.pdfmaster.app.engine.ocr.OcrEngine
import com.pdfmaster.app.engine.pdf.PdfEngine
import com.pdfmaster.app.engine.pdf.PdfTextParser
import com.pdfmaster.app.engine.word.DocxEngine
import com.pdfmaster.app.model.ConversionProgress
import com.pdfmaster.app.model.ConversionResult
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.ExcelCell
import com.pdfmaster.app.model.ExcelSheetData
import com.pdfmaster.app.model.ExcelWorkbookData
import com.pdfmaster.app.model.MarginSize
import com.pdfmaster.app.model.PageOrientation
import com.pdfmaster.app.model.PaperSizeOption
import com.pdfmaster.app.model.PdfAnnotation
import com.pdfmaster.app.model.PdfToolMode
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

enum class FileFilterTab { RECENT, PDF, EXCEL, CONVERTED, FAVORITES }
enum class FileSortMode { DATE, NAME, SIZE }

class MainViewModel(application: Application) : AndroidViewModel(application) {

    val repo = DocumentRepository(application)

    private val _documents = MutableStateFlow<List<DocumentItem>>(emptyList())
    val documents: StateFlow<List<DocumentItem>> = _documents.asStateFlow()

    private val _isArabic = MutableStateFlow(true)
    val isArabic: StateFlow<Boolean> = _isArabic.asStateFlow()

    private val _isDarkTheme = MutableStateFlow(false)
    val isDarkTheme: StateFlow<Boolean> = _isDarkTheme.asStateFlow()

    private val _activeDocument = MutableStateFlow<DocumentItem?>(null)
    val activeDocument: StateFlow<DocumentItem?> = _activeDocument.asStateFlow()

    private val _activeWorkbook = MutableStateFlow<ExcelWorkbookData?>(null)
    val activeWorkbook: StateFlow<ExcelWorkbookData?> = _activeWorkbook.asStateFlow()

    private val _conversionProgress = MutableStateFlow(ConversionProgress())
    val conversionProgress: StateFlow<ConversionProgress> = _conversionProgress.asStateFlow()

    private val _extractionError = MutableStateFlow<String?>(null)
    val extractionError: StateFlow<String?> = _extractionError.asStateFlow()

    private val _lastResult = MutableStateFlow<ConversionResult?>(null)
    val lastResult: StateFlow<ConversionResult?> = _lastResult.asStateFlow()

    private val _toastMessage = MutableStateFlow<String?>(null)
    val toastMessage: StateFlow<String?> = _toastMessage.asStateFlow()

    private val _annotations = MutableStateFlow<List<PdfAnnotation>>(emptyList())
    val annotations: StateFlow<List<PdfAnnotation>> = _annotations.asStateFlow()

    private val _undoStack = mutableListOf<List<PdfAnnotation>>()
    private val _redoStack = mutableListOf<List<PdfAnnotation>>()

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _filterTab = MutableStateFlow(FileFilterTab.RECENT)
    val filterTab: StateFlow<FileFilterTab> = _filterTab.asStateFlow()

    private val _sortMode = MutableStateFlow(FileSortMode.DATE)
    val sortMode: StateFlow<FileSortMode> = _sortMode.asStateFlow()

    private var conversionJob: Job? = null

    init {
        viewModelScope.launch {
            _documents.value = repo.loadOrSeedDocuments()
        }
    }

    fun toggleLanguage() {
        _isArabic.value = !_isArabic.value
    }

    fun toggleTheme() {
        _isDarkTheme.value = !_isDarkTheme.value
    }

    fun clearToast() {
        _toastMessage.value = null
    }

    fun showToast(msg: String) {
        _toastMessage.value = msg
    }

    fun setSearchQuery(q: String) {
        _searchQuery.value = q
    }

    fun setFilterTab(tab: FileFilterTab) {
        _filterTab.value = tab
    }

    fun setSortMode(mode: FileSortMode) {
        _sortMode.value = mode
    }

    fun selectDocument(doc: DocumentItem) {
        _activeDocument.value = doc
        if (doc.kind == DocumentKind.PDF) {
            _annotations.value = emptyList()
            _undoStack.clear()
            _redoStack.clear()
        }
    }

    fun openExcelDocument(doc: DocumentItem, onOpened: () -> Unit) {
        viewModelScope.launch {
            val wb = withContext(Dispatchers.IO) { XlsxEngine.readXlsx(File(doc.filePath)) }
            _activeDocument.value = doc
            _activeWorkbook.value = wb.copy(sourceDocId = doc.id)
            onOpened()
        }
    }

    fun importUri(uri: Uri, onImported: (DocumentItem) -> Unit = {}) {
        viewModelScope.launch {
            val item = repo.importFromUri(uri)
            if (item != null) {
                upsertDocument(item)
                _activeDocument.value = item
                _toastMessage.value = if (_isArabic.value) "تم استيراد: ${item.name}" else "Imported: ${item.name}"
                onImported(item)
            } else {
                _toastMessage.value = if (_isArabic.value) "تعذر استيراد الملف" else "Failed to import file"
            }
        }
    }

    fun toggleFavorite(docId: String) {
        val updated = _documents.value.map {
            if (it.id == docId) it.copy(isFavorite = !it.isFavorite) else it
        }
        _documents.value = updated
        viewModelScope.launch { repo.saveIndex(updated) }
    }

    fun renameDocument(docId: String, newName: String) {
        val clean = newName.trim()
        if (clean.isEmpty()) return
        val updated = _documents.value.map { doc ->
            if (doc.id == docId) {
                val oldFile = File(doc.filePath)
                val targetFile = repo.uniqueFile(clean)
                val moved = runCatching { oldFile.renameTo(targetFile) }.getOrDefault(false)
                if (moved) {
                    doc.copy(name = targetFile.name, filePath = targetFile.absolutePath, updatedAt = System.currentTimeMillis())
                } else {
                    doc.copy(name = clean, updatedAt = System.currentTimeMillis())
                }
            } else doc
        }
        _documents.value = updated
        viewModelScope.launch { repo.saveIndex(updated) }
    }

    fun deleteDocument(docId: String) {
        val target = _documents.value.find { it.id == docId } ?: return
        runCatching { File(target.filePath).delete() }
        target.thumbnailPath?.let { runCatching { File(it).delete() } }
        val updated = _documents.value.filterNot { it.id == docId }
        _documents.value = updated
        if (_activeDocument.value?.id == docId) _activeDocument.value = null
        viewModelScope.launch { repo.saveIndex(updated) }
    }

    fun buildShareIntent(doc: DocumentItem): Intent = repo.buildShareIntent(doc)

    fun buildOpenIntent(doc: DocumentItem): Intent = repo.buildOpenIntent(doc)

    fun saveCopyToUri(doc: DocumentItem, destUri: Uri) {
        viewModelScope.launch {
            val ok = repo.copyFileToSafUri(File(doc.filePath), destUri)
            _toastMessage.value = if (ok) {
                if (_isArabic.value) "تم حفظ النسخة بنجاح" else "Copy saved successfully"
            } else {
                if (_isArabic.value) "تعذر حفظ الملف" else "Failed to save copy"
            }
        }
    }

    private suspend fun upsertDocument(item: DocumentItem) {
        val list = listOf(item) + _documents.value.filterNot { it.id == item.id }
        _documents.value = list
        repo.saveIndex(list)
    }

    // ---- PDF Reader Helpers ----
    suspend fun extractPageLines(doc: DocumentItem): List<List<String>> = withContext(Dispatchers.IO) {
        PdfTextParser.extractAllPagesLines(File(doc.filePath), doc.pageCount)
    }

    // ---- PDF Editor Annotations ----
    fun addAnnotation(ann: PdfAnnotation) {
        _undoStack.add(_annotations.value)
        _redoStack.clear()
        _annotations.value = _annotations.value + ann
    }

    fun undoAnnotation() {
        if (_undoStack.isNotEmpty()) {
            _redoStack.add(_annotations.value)
            _annotations.value = _undoStack.removeAt(_undoStack.lastIndex)
        }
    }

    fun redoAnnotation() {
        if (_redoStack.isNotEmpty()) {
            _undoStack.add(_annotations.value)
            _annotations.value = _redoStack.removeAt(_redoStack.lastIndex)
        }
    }

    fun saveSignatureBitmap(bmp: Bitmap): String {
        val file = File(repo.signaturesDir, "sig_${System.currentTimeMillis()}.png")
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 95, it) }
        return file.absolutePath
    }

    fun saveEditedPdf(doc: DocumentItem, onSaved: (ConversionResult) -> Unit) {
        viewModelScope.launch {
            val base = doc.name.substringBeforeLast('.')
            val outFile = repo.uniqueFile("${base}_edited.pdf")
            val pages = PdfEngine.applyAnnotationsToPdf(File(doc.filePath), _annotations.value, outFile)
            val savedItem = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
            upsertDocument(savedItem)
            _activeDocument.value = savedItem
            val res = ConversionResult(
                docId = savedItem.id,
                fileName = savedItem.name,
                kind = DocumentKind.PDF,
                sizeBytes = savedItem.sizeBytes,
                summary = if (_isArabic.value) "تم حفظ $pages صفحة مع التعديلات" else "Saved $pages annotated pages"
            )
            _lastResult.value = res
            onSaved(res)
        }
    }

    // ---- PDF -> Excel & OCR ----
    fun clearExtractionError() {
        _extractionError.value = null
    }

    fun cancelConversion() {
        conversionJob?.cancel()
        conversionJob = null
        _conversionProgress.value = ConversionProgress(isRunning = false)
    }

    fun convertPdfToExcel(
        doc: DocumentItem,
        pageRangeText: String,
        useOcr: Boolean,
        onReadyToPreview: () -> Unit
    ) {
        conversionJob?.cancel()
        _extractionError.value = null
        conversionJob = viewModelScope.launch {
            try {
                val ar = _isArabic.value
                _conversionProgress.value = ConversionProgress(
                    isRunning = true,
                    stageMessage = if (ar) "تحليل الصفحات..." else "Analyzing pages...",
                    percent = 12
                )
                delay(180)

                val sheets: List<ExcelSheetData> = if (doc.kind == DocumentKind.IMAGE) {
                    val res = OcrEngine.analyzeImageFile(File(doc.filePath), ar)
                    res.sheets
                } else {
                    val pages = TableExtractor.parsePageRange(pageRangeText, doc.pageCount)
                        .ifEmpty { (1..doc.pageCount).toList() }
                    OcrEngine.analyzePdfPages(
                        pdfFile = File(doc.filePath),
                        pageNumbers1Based = pages,
                        useOcrMode = useOcr,
                        isArabicPreferred = ar
                    ) { stage, pct ->
                        _conversionProgress.value = ConversionProgress(
                            isRunning = true,
                            stageMessage = stage,
                            percent = pct
                        )
                    }
                }

                if (sheets.isEmpty()) {
                    _conversionProgress.value = ConversionProgress(isRunning = false)
                    _extractionError.value = if (doc.kind == DocumentKind.IMAGE) {
                        if (ar) "لم يتم التعرف على نص داخل الصورة. يتطلب هذا النوع خدمة OCR فعلية؛ لم يتم إنشاء بيانات وهمية." else "No text was recognized in this image. This requires a real OCR service; no placeholder data was created."
                    } else if (ar) {
                        "لم يتم العثور على جدول حقيقي في الصفحات المحددة. يبدو أن الملف يحتوي على نص كتاب أو فقرات؛ Excel مخصص للجداول. لتحرير نص الكتاب استخدم أداة PDF إلى Word. أما الصفحات المصورة فتحتاج OCR فعلياً."
                    } else {
                        "No real table was found in the selected pages. This looks like book text or paragraphs; Excel is for tables. Use PDF to Word to edit book text. Scanned image-only pages require real OCR."
                    }
                    return@launch
                }

                _conversionProgress.value = ConversionProgress(
                    isRunning = true,
                    stageMessage = if (ar) "تجهيز المعاينة والتنسيق..." else "Preparing preview & styles...",
                    percent = 96
                )
                delay(150)

                val baseName = doc.name.substringBeforeLast('.')
                _activeWorkbook.value = ExcelWorkbookData(
                    fileName = "$baseName.xlsx",
                    sheets = sheets,
                    sourceDocId = doc.id
                )
                _conversionProgress.value = ConversionProgress(isRunning = false)
                onReadyToPreview()
            } catch (_: CancellationException) {
                _conversionProgress.value = ConversionProgress(isRunning = false)
            } catch (t: Throwable) {
                _conversionProgress.value = ConversionProgress(isRunning = false)
                _extractionError.value = if (_isArabic.value) {
                    "تعذر استخراج جدول من هذه الصفحة."
                } else {
                    t.message ?: "Could not extract a table from this page."
                }
            }
        }
    }

    // ---- Excel Editor Mutators ----
    fun updateWorkbookCell(sheetIdx: Int, rowIdx: Int, colIdx: Int, newValue: String) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx) sheet
            else {
                val newRows = sheet.rows.mapIndexed { rI, row ->
                    if (rI != rowIdx) row
                    else row.mapIndexed { cI, cell ->
                        if (cI != colIdx) cell else TableExtractor.classifyCell(newValue)
                    }
                }
                sheet.copy(rows = newRows)
            }
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun updateWorkbookHeader(sheetIdx: Int, colIdx: Int, newHeader: String) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx) sheet
            else sheet.copy(headers = sheet.headers.mapIndexed { cI, h -> if (cI == colIdx) newHeader else h })
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun addWorkbookRow(sheetIdx: Int) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx) sheet
            else sheet.copy(rows = sheet.rows + listOf(sheet.headers.map { ExcelCell("") }))
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun deleteWorkbookRow(sheetIdx: Int, rowIdx: Int) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx || sheet.rows.size <= 1) sheet
            else sheet.copy(rows = sheet.rows.filterIndexed { i, _ -> i != rowIdx })
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun addWorkbookColumn(sheetIdx: Int) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx) sheet
            else {
                val label = if (sheet.rtl) "عمود ${sheet.headers.size + 1}" else "Col ${sheet.headers.size + 1}"
                sheet.copy(
                    headers = sheet.headers + label,
                    rows = sheet.rows.map { it + ExcelCell("") }
                )
            }
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun deleteWorkbookColumn(sheetIdx: Int, colIdx: Int) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx || sheet.headers.size <= 1) sheet
            else sheet.copy(
                headers = sheet.headers.filterIndexed { i, _ -> i != colIdx },
                rows = sheet.rows.map { row -> row.filterIndexed { i, _ -> i != colIdx } }
            )
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun swapWorkbookColumns(sheetIdx: Int, colA: Int, colB: Int) {
        val wb = _activeWorkbook.value ?: return
        val updatedSheets = wb.sheets.mapIndexed { sI, sheet ->
            if (sI != sheetIdx || colA !in sheet.headers.indices || colB !in sheet.headers.indices) sheet
            else {
                val newH = sheet.headers.toMutableList().also {
                    val tmp = it[colA]; it[colA] = it[colB]; it[colB] = tmp
                }
                val newRows = sheet.rows.map { row ->
                    row.toMutableList().also {
                        val tmp = it[colA]; it[colA] = it[colB]; it[colB] = tmp
                    }
                }
                sheet.copy(headers = newH, rows = newRows)
            }
        }
        _activeWorkbook.value = wb.copy(sheets = updatedSheets)
    }

    fun exportWorkbookToXlsx(onExported: (ConversionResult) -> Unit) {
        val wb = _activeWorkbook.value ?: return
        viewModelScope.launch {
            val outName = if (wb.fileName.endsWith(".xlsx", true)) wb.fileName else "${wb.fileName}.xlsx"
            val outFile = repo.uniqueFile(outName)
            withContext(Dispatchers.IO) {
                XlsxEngine.writeXlsx(wb, outFile)
            }
            val item = repo.registerFile(outFile, DocumentKind.XLSX, isConverted = true)
            upsertDocument(item)
            val totalRows = wb.sheets.sumOf { it.rows.size }
            val res = ConversionResult(
                docId = item.id,
                fileName = item.name,
                kind = DocumentKind.XLSX,
                sizeBytes = item.sizeBytes,
                summary = if (_isArabic.value) {
                    "${wb.sheets.size} ورقة عمل • $totalRows صف بيانات"
                } else {
                    "${wb.sheets.size} sheets • $totalRows data rows"
                },
                workbook = wb
            )
            _lastResult.value = res
            onExported(res)
        }
    }

    // ---- Excel -> PDF ----
    fun convertExcelToPdf(
        doc: DocumentItem,
        selectedSheetIndices: List<Int>,
        paperSize: PaperSizeOption,
        orientation: PageOrientation,
        margin: MarginSize,
        onDone: (ConversionResult) -> Unit
    ) {
        viewModelScope.launch {
            val wb = withContext(Dispatchers.IO) { XlsxEngine.readXlsx(File(doc.filePath)) }
            val outFile = repo.uniqueFile("${doc.name.substringBeforeLast('.')}.pdf")
            val pageCount = PdfEngine.excelToPdf(wb, selectedSheetIndices, paperSize, orientation, margin, outFile)
            val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
            upsertDocument(item)
            val res = ConversionResult(
                docId = item.id,
                fileName = item.name,
                kind = DocumentKind.PDF,
                sizeBytes = item.sizeBytes,
                summary = if (_isArabic.value) "$pageCount صفحة PDF بتنسيق ${paperSize.label}" else "$pageCount PDF pages (${paperSize.label})"
            )
            _lastResult.value = res
            onDone(res)
        }
    }

    // ---- PDF Suite Tools ----
    fun runPdfTool(
        mode: PdfToolMode,
        primaryDoc: DocumentItem?,
        secondaryDoc: DocumentItem? = null,
        titleInput: String = "",
        bodyInput: String = "",
        pageRangeInput: String = "",
        rotationDeg: Int = 90,
        onDone: (ConversionResult) -> Unit
    ) {
        viewModelScope.launch {
            val ar = _isArabic.value
            when (mode) {
                PdfToolMode.CREATE -> {
                    val safeTitle = titleInput.ifBlank { if (ar) "مستند جديد" else "New Document" }
                    val safeBody = bodyInput.ifBlank { if (ar) "تم إنشاء هذا المستند بواسطة PDF Master." else "Created with PDF Master." }
                    val outFile = repo.uniqueFile("${safeTitle.take(28)}.pdf")
                    val pages = PdfEngine.createPdfFromText(safeTitle, safeBody, outFile)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = false)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم إنشاء $pages صفحة" else "Created $pages pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.MERGE -> {
                    val d1 = primaryDoc ?: return@launch
                    val d2 = secondaryDoc ?: return@launch
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_merged.pdf")
                    val pages = PdfEngine.mergePdfs(listOf(File(d1.filePath), File(d2.filePath)), outFile)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم دمج $pages صفحة" else "Merged $pages pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.SPLIT -> {
                    val d1 = primaryDoc ?: return@launch
                    val splitAt = (d1.pageCount / 2).coerceAtLeast(1)
                    val part1Pages = (1..splitAt).toList()
                    val part2Pages = ((splitAt + 1)..d1.pageCount).toList()
                    val out1 = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_part1.pdf")
                    PdfEngine.extractOrReorderPages(File(d1.filePath), part1Pages, out1)
                    val item1 = repo.registerFile(out1, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item1)
                    if (part2Pages.isNotEmpty()) {
                        val out2 = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_part2.pdf")
                        PdfEngine.extractOrReorderPages(File(d1.filePath), part2Pages, out2)
                        upsertDocument(repo.registerFile(out2, DocumentKind.PDF, isConverted = true))
                    }
                    val res = ConversionResult(item1.id, item1.name, DocumentKind.PDF, item1.sizeBytes, if (ar) "تم تقسيم الملف بنجاح" else "Split completed")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.COMPRESS -> {
                    val d1 = primaryDoc ?: return@launch
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_compressed.pdf")
                    val pages = PdfEngine.extractOrReorderPages(File(d1.filePath), (1..d1.pageCount).toList(), outFile, renderScale = 1.15f)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم ضغط $pages صفحة" else "Compressed $pages pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.ROTATE -> {
                    val d1 = primaryDoc ?: return@launch
                    val pages = TableExtractor.parsePageRange(pageRangeInput, d1.pageCount).ifEmpty { (1..d1.pageCount).toList() }
                    val rotMap = pages.associateWith { rotationDeg }
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_rotated.pdf")
                    val count = PdfEngine.extractOrReorderPages(File(d1.filePath), (1..d1.pageCount).toList(), outFile, rotationsDegByPage = rotMap)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم تدوير $count صفحة" else "Rotated $count pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.EXTRACT -> {
                    val d1 = primaryDoc ?: return@launch
                    val pages = TableExtractor.parsePageRange(pageRangeInput, d1.pageCount).ifEmpty { listOf(1) }
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_extracted.pdf")
                    val count = PdfEngine.extractOrReorderPages(File(d1.filePath), pages, outFile)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم استخراج $count صفحة" else "Extracted $count pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.DELETE -> {
                    val d1 = primaryDoc ?: return@launch
                    val toDelete = TableExtractor.parsePageRange(pageRangeInput, d1.pageCount).toSet()
                    val remaining = (1..d1.pageCount).filterNot { it in toDelete }.ifEmpty { listOf(1) }
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_trimmed.pdf")
                    val count = PdfEngine.extractOrReorderPages(File(d1.filePath), remaining, outFile)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "الصفحات المتبقية: $count" else "Remaining pages: $count")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.REORDER -> {
                    val d1 = primaryDoc ?: return@launch
                    val customOrder = pageRangeInput.split(Regex("[,،\\s]+"))
                        .mapNotNull { it.toIntOrNull() }
                        .filter { it in 1..d1.pageCount }
                        .ifEmpty { (1..d1.pageCount).reversed().toList() }
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_reordered.pdf")
                    val count = PdfEngine.extractOrReorderPages(File(d1.filePath), customOrder, outFile)
                    val item = repo.registerFile(outFile, DocumentKind.PDF, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(item.id, item.name, DocumentKind.PDF, item.sizeBytes, if (ar) "تم إعادة ترتيب $count صفحة" else "Reordered $count pages")
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.PDF_TO_WORD -> {
                    val d1 = primaryDoc ?: return@launch
                    val selectedPages = TableExtractor.parsePageRange(pageRangeInput, d1.pageCount)
                        .ifEmpty { (1..d1.pageCount).toList() }
                    val allPagesLines = PdfTextParser.extractAllPagesLines(File(d1.filePath), d1.pageCount)
                    val selectedPageLines = selectedPages.mapNotNull { pageNumber ->
                        allPagesLines.getOrNull(pageNumber - 1)
                    }
                    if (selectedPageLines.flatten().none { it.isNotBlank() }) {
                        _toastMessage.value = if (ar) {
                            "لم أتمكن من استخراج نص من هذه الصفحات. قد يكون PDF ممسوحاً ضوئياً كصور؛ لا يمكن تحويله إلى Word قابل للتحرير قبل إجراء OCR فعلي."
                        } else {
                            "No selectable text was found on these pages. The PDF may be scanned images; real OCR is required before it can become editable Word text."
                        }
                        return@launch
                    }
                    val outFile = repo.uniqueFile("${d1.name.substringBeforeLast('.')}_editable.docx")
                    withContext(Dispatchers.IO) {
                        DocxEngine.writeDocxFromPages(d1.name.substringBeforeLast('.'), selectedPageLines, outFile)
                    }
                    val item = repo.registerFile(outFile, DocumentKind.DOCX, isConverted = true)
                    upsertDocument(item)
                    val res = ConversionResult(
                        item.id,
                        item.name,
                        DocumentKind.DOCX,
                        item.sizeBytes,
                        if (ar) "تم تصدير ${selectedPages.size} صفحة إلى Word قابل للتحرير" else "Exported ${selectedPages.size} pages to editable Word"
                    )
                    _lastResult.value = res
                    onDone(res)
                }
                PdfToolMode.PDF_TO_IMAGES -> {
                    val d1 = primaryDoc ?: return@launch
                    val imgFiles = PdfEngine.pdfToImages(File(d1.filePath), repo.docsDir, d1.name.substringBeforeLast('.'))
                    if (imgFiles.isNotEmpty()) {
                        var firstItem: DocumentItem? = null
                        imgFiles.forEach { img ->
                            val reg = repo.registerFile(img, DocumentKind.IMAGE, isConverted = true)
                            upsertDocument(reg)
                            if (firstItem == null) firstItem = reg
                        }
                        val first = firstItem!!
                        val res = ConversionResult(first.id, first.name, DocumentKind.IMAGE, first.sizeBytes, if (ar) "تم تصدير ${imgFiles.size} صور PNG" else "Exported ${imgFiles.size} PNG images")
                        _lastResult.value = res
                        onDone(res)
                    }
                }
            }
        }
    }
}
