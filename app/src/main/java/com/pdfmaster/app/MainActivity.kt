package com.pdfmaster.app

import android.content.Intent
import android.widget.Toast
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.TableChart
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.PdfToolMode
import com.pdfmaster.app.ui.screens.ExcelEditorScreen
import com.pdfmaster.app.ui.screens.ExcelToPdfScreen
import com.pdfmaster.app.ui.screens.FileManagerScreen
import com.pdfmaster.app.ui.screens.HomeScreen
import com.pdfmaster.app.ui.screens.PdfEditorScreen
import com.pdfmaster.app.ui.screens.PdfReaderScreen
import com.pdfmaster.app.ui.screens.PdfToExcelScreen
import com.pdfmaster.app.ui.screens.PdfToolsScreen
import com.pdfmaster.app.ui.screens.ResultScreen
import com.pdfmaster.app.ui.strings.getStrings
import com.pdfmaster.app.ui.theme.PdfMasterTheme
import com.pdfmaster.app.viewmodel.MainViewModel
import com.pdfmaster.app.engine.pdf.PdfTextParser

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // PDFBox needs Android resources initialized before the first extraction.
        runCatching { PdfTextParser.initialize(applicationContext) }
        val initialUri = intent?.data
        setContent {
            val vm: MainViewModel = viewModel()
            LaunchedEffect(initialUri) {
                if (initialUri != null) {
                    vm.importUri(initialUri)
                }
            }
            PdfMasterRootApp(vm)
        }
    }
}

private object Routes {
    const val HOME = "home"
    const val FILES = "files"
    const val PDF_TO_EXCEL = "pdf_to_excel"
    const val EXCEL_TO_PDF = "excel_to_pdf"
    const val EXCEL_EDITOR = "excel_editor"
    const val PDF_READER = "pdf_reader"
    const val PDF_EDITOR = "pdf_editor"
    const val PDF_TOOLS = "pdf_tools"
    const val RESULT = "result"
}

@Composable
fun PdfMasterRootApp(vm: MainViewModel) {
    val context = LocalContext.current
    val navController = rememberNavController()

    val documents by vm.documents.collectAsState()
    val isArabic by vm.isArabic.collectAsState()
    val isDarkTheme by vm.isDarkTheme.collectAsState()
    val activeDoc by vm.activeDocument.collectAsState()
    val activeWorkbook by vm.activeWorkbook.collectAsState()
    val conversionProgress by vm.conversionProgress.collectAsState()
    val extractionError by vm.extractionError.collectAsState()
    val lastResult by vm.lastResult.collectAsState()
    val toastMessage by vm.toastMessage.collectAsState()
    val annotations by vm.annotations.collectAsState()
    val searchQuery by vm.searchQuery.collectAsState()
    val filterTab by vm.filterTab.collectAsState()
    val sortMode by vm.sortMode.collectAsState()

    var pendingOcrFlag by remember { mutableStateOf(false) }
    var activeToolMode by remember { mutableStateOf(PdfToolMode.CREATE) }
    var docPendingSaveCopy by remember { mutableStateOf<DocumentItem?>(null) }

    val strings = remember(isArabic) { getStrings(isArabic) }
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(toastMessage) {
        val msg = toastMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearToast()
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            vm.importUri(uri)
        }
    }

    val saveCopyLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("*/*")
    ) { destUri ->
        val doc = docPendingSaveCopy
        if (destUri != null && doc != null) {
            vm.saveCopyToUri(doc, destUri)
        }
        docPendingSaveCopy = null
    }

    fun launchImportPicker() {
        importLauncher.launch(
            arrayOf(
                "application/pdf",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "image/*"
            )
        )
    }

    fun shareDocument(doc: DocumentItem) {
        runCatching {
            val intent = vm.buildShareIntent(doc)
            context.startActivity(Intent.createChooser(intent, strings.shareFile))
        }.onFailure {
            Toast.makeText(context, if (isArabic) "تعذرت مشاركة الملف" else "Could not share file", Toast.LENGTH_LONG).show()
        }
    }

    fun openDocxDocument(doc: DocumentItem) {
        runCatching {
            val intent = vm.buildOpenIntent(doc)
            // MainActivity itself accepts DOCX files for importing, so deliberately
            // check for an external office viewer rather than resolving to this app.
            val hasExternalViewer = context.packageManager
                .queryIntentActivities(intent, 0)
                .any { info -> info.activityInfo?.packageName?.let { it != context.packageName } == true }
            if (!hasExternalViewer) {
                Toast.makeText(
                    context,
                    if (isArabic) "لا يوجد تطبيق مكتبي لفتح DOCX. ثبّت Microsoft Word أو WPS Office ثم حاول مجدداً." else "No external DOCX editor is installed. Install Microsoft Word or WPS Office and try again.",
                    Toast.LENGTH_LONG
                ).show()
            } else {
                context.startActivity(
                    Intent.createChooser(intent, if (isArabic) "فتح المستند باستخدام" else "Open document with")
                )
            }
        }.onFailure {
            Toast.makeText(
                context,
                if (isArabic) "تعذر فتح مستند Word. تأكد من وجود الملف وثبّت تطبيقاً لفتح DOCX." else "Could not open the Word document. Check the file and install a DOCX viewer.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    fun openDocumentSmart(doc: DocumentItem) {
        vm.selectDocument(doc)
        when (doc.kind) {
            DocumentKind.PDF -> navController.navigate(Routes.PDF_READER)
            DocumentKind.XLSX -> vm.openExcelDocument(doc) {
                navController.navigate(Routes.EXCEL_EDITOR)
            }
            DocumentKind.IMAGE -> {
                pendingOcrFlag = true
                navController.navigate(Routes.PDF_TO_EXCEL)
            }
            DocumentKind.DOCX -> openDocxDocument(doc)
        }
    }

    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: Routes.HOME
    val showBottomBar = currentRoute in listOf(Routes.HOME, Routes.FILES, Routes.PDF_TO_EXCEL, Routes.EXCEL_TO_PDF)

    PdfMasterTheme(darkTheme = isDarkTheme) {
        CompositionLocalProvider(
            LocalLayoutDirection provides if (isArabic) LayoutDirection.Rtl else LayoutDirection.Ltr
        ) {
            Scaffold(
                snackbarHost = { SnackbarHost(snackbarHostState) },
                bottomBar = {
                    if (showBottomBar) {
                        NavigationBar {
                            NavigationBarItem(
                                selected = currentRoute == Routes.HOME,
                                onClick = {
                                    navController.navigate(Routes.HOME) {
                                        popUpTo(Routes.HOME) { inclusive = true }
                                    }
                                },
                                icon = { Icon(Icons.Filled.Home, contentDescription = null) },
                                label = { Text(strings.home) }
                            )
                            NavigationBarItem(
                                selected = currentRoute == Routes.FILES,
                                onClick = { navController.navigate(Routes.FILES) },
                                icon = { Icon(Icons.Filled.Folder, contentDescription = null) },
                                label = { Text(strings.fileManager) }
                            )
                            NavigationBarItem(
                                selected = currentRoute == Routes.PDF_TO_EXCEL,
                                onClick = {
                                    pendingOcrFlag = false
                                    navController.navigate(Routes.PDF_TO_EXCEL)
                                },
                                icon = { Icon(Icons.Filled.TableChart, contentDescription = null) },
                                label = { Text(strings.pdfToExcel) }
                            )
                            NavigationBarItem(
                                selected = currentRoute == Routes.EXCEL_TO_PDF,
                                onClick = { navController.navigate(Routes.EXCEL_TO_PDF) },
                                icon = { Icon(Icons.Filled.PictureAsPdf, contentDescription = null) },
                                label = { Text(strings.excelToPdf) }
                            )
                        }
                    }
                }
            ) { innerPadding ->
                Box(modifier = Modifier.padding(innerPadding)) {
                    NavHost(navController = navController, startDestination = Routes.HOME) {
                        composable(Routes.HOME) {
                            HomeScreen(
                                documents = documents,
                                strings = strings,
                                isArabic = isArabic,
                                isDarkTheme = isDarkTheme,
                                onToggleLanguage = vm::toggleLanguage,
                                onToggleTheme = vm::toggleTheme,
                                onImportFile = ::launchImportPicker,
                                onOpenDocument = ::openDocumentSmart,
                                onOpenPdfToExcel = { useOcr ->
                                    pendingOcrFlag = useOcr
                                    navController.navigate(Routes.PDF_TO_EXCEL)
                                },
                                onOpenExcelToPdf = { navController.navigate(Routes.EXCEL_TO_PDF) },
                                onOpenEditor = {
                                    val pdf = activeDoc?.takeIf { it.kind == DocumentKind.PDF }
                                        ?: documents.firstOrNull { it.kind == DocumentKind.PDF }
                                    if (pdf != null) {
                                        vm.selectDocument(pdf)
                                        navController.navigate(Routes.PDF_EDITOR)
                                    } else {
                                        launchImportPicker()
                                    }
                                },
                                onOpenPdfTool = { mode ->
                                    activeToolMode = mode
                                    navController.navigate(Routes.PDF_TOOLS)
                                },
                                onShareDocument = ::shareDocument,
                                onToggleFavorite = vm::toggleFavorite,
                                onRenameDocument = vm::renameDocument,
                                onDeleteDocument = vm::deleteDocument
                            )
                        }

                        composable(Routes.FILES) {
                            FileManagerScreen(
                                documents = documents,
                                searchQuery = searchQuery,
                                filterTab = filterTab,
                                sortMode = sortMode,
                                strings = strings,
                                onSearchChange = vm::setSearchQuery,
                                onFilterChange = vm::setFilterTab,
                                onSortChange = vm::setSortMode,
                                onImportFile = ::launchImportPicker,
                                onOpenDocument = ::openDocumentSmart,
                                onToggleFavorite = vm::toggleFavorite,
                                onShareDocument = ::shareDocument,
                                onRenameDocument = vm::renameDocument,
                                onDeleteDocument = vm::deleteDocument
                            )
                        }

                        composable(Routes.PDF_TO_EXCEL) {
                            PdfToExcelScreen(
                                documents = documents,
                                selectedDoc = activeDoc,
                                initialUseOcr = pendingOcrFlag,
                                progress = conversionProgress,
                                errorMessage = extractionError,
                                strings = strings,
                                onSelectDoc = vm::selectDocument,
                                onImportFile = ::launchImportPicker,
                                onStartConvert = { doc, pageRange, useOcr ->
                                    vm.convertPdfToExcel(doc, pageRange, useOcr) {
                                        navController.navigate(Routes.EXCEL_EDITOR)
                                    }
                                },
                                onCancelConvert = vm::cancelConversion,
                                onDismissError = vm::clearExtractionError,
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.EXCEL_EDITOR) {
                            ExcelEditorScreen(
                                workbook = activeWorkbook,
                                strings = strings,
                                onUpdateCell = vm::updateWorkbookCell,
                                onUpdateHeader = vm::updateWorkbookHeader,
                                onAddRow = vm::addWorkbookRow,
                                onDeleteRow = vm::deleteWorkbookRow,
                                onAddColumn = vm::addWorkbookColumn,
                                onDeleteColumn = vm::deleteWorkbookColumn,
                                onSwapColumns = vm::swapWorkbookColumns,
                                onExportXlsx = {
                                    vm.exportWorkbookToXlsx {
                                        navController.navigate(Routes.RESULT)
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.EXCEL_TO_PDF) {
                            ExcelToPdfScreen(
                                documents = documents,
                                selectedDoc = activeDoc,
                                strings = strings,
                                onSelectDoc = vm::selectDocument,
                                onImportFile = ::launchImportPicker,
                                onExportPdf = { doc, sheets, paper, orient, margin ->
                                    vm.convertExcelToPdf(doc, sheets, paper, orient, margin) {
                                        navController.navigate(Routes.RESULT)
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.PDF_READER) {
                            PdfReaderScreen(
                                doc = activeDoc,
                                strings = strings,
                                onOpenEditor = { navController.navigate(Routes.PDF_EDITOR) },
                                onOpenPdfToExcel = {
                                    pendingOcrFlag = false
                                    navController.navigate(Routes.PDF_TO_EXCEL)
                                },
                                onOpenPdfToWord = {
                                    activeToolMode = PdfToolMode.PDF_TO_WORD
                                    navController.navigate(Routes.PDF_TOOLS)
                                },
                                onShareFile = ::shareDocument,
                                onShowMessage = vm::showToast,
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.PDF_EDITOR) {
                            PdfEditorScreen(
                                doc = activeDoc,
                                annotations = annotations,
                                strings = strings,
                                onAddAnnotation = vm::addAnnotation,
                                onUndo = vm::undoAnnotation,
                                onRedo = vm::redoAnnotation,
                                onSaveSignatureBitmap = vm::saveSignatureBitmap,
                                onSavePdf = { doc ->
                                    vm.saveEditedPdf(doc) {
                                        navController.navigate(Routes.RESULT)
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.PDF_TOOLS) {
                            PdfToolsScreen(
                                mode = activeToolMode,
                                documents = documents,
                                strings = strings,
                                selectedDoc = activeDoc,
                                onExecuteTool = { primary, secondary, title, body, pageRange, rotDeg ->
                                    vm.runPdfTool(
                                        mode = activeToolMode,
                                        primaryDoc = primary,
                                        secondaryDoc = secondary,
                                        titleInput = title,
                                        bodyInput = body,
                                        pageRangeInput = pageRange,
                                        rotationDeg = rotDeg
                                    ) {
                                        navController.navigate(Routes.RESULT)
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable(Routes.RESULT) {
                            val resultDoc = lastResult?.let { res ->
                                documents.find { it.id == res.docId }
                            }
                            ResultScreen(
                                result = lastResult,
                                strings = strings,
                                onOpenFile = {
                                    resultDoc?.let(::openDocumentSmart)
                                },
                                onShareFile = {
                                    resultDoc?.let(::shareDocument)
                                },
                                onSaveCopy = {
                                    if (resultDoc != null) {
                                        docPendingSaveCopy = resultDoc
                                        saveCopyLauncher.launch(resultDoc.name)
                                    }
                                },
                                onReconvert = { navController.popBackStack() },
                                onBackHome = {
                                    navController.navigate(Routes.HOME) {
                                        popUpTo(Routes.HOME) { inclusive = true }
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}
