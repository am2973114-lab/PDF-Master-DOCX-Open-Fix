package com.pdfmaster.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Article
import androidx.compose.material.icons.filled.Compress
import androidx.compose.material.icons.filled.ContentCut
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.FileCopy
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.MergeType
import androidx.compose.material.icons.filled.NoteAdd
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material.icons.filled.TableChart
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.ExcelGreen
import com.pdfmaster.app.model.PdfRed
import com.pdfmaster.app.model.PdfToolMode
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.components.DocumentRowCard
import com.pdfmaster.app.ui.strings.AppStrings

private data class ToolTile(
    val id: String,
    val label: String,
    val icon: ImageVector,
    val tint: Color
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    documents: List<DocumentItem>,
    strings: AppStrings,
    isArabic: Boolean,
    isDarkTheme: Boolean,
    onToggleLanguage: () -> Unit,
    onToggleTheme: () -> Unit,
    onImportFile: () -> Unit,
    onOpenDocument: (DocumentItem) -> Unit,
    onOpenPdfToExcel: (useOcr: Boolean) -> Unit,
    onOpenExcelToPdf: () -> Unit,
    onOpenEditor: () -> Unit,
    onOpenPdfTool: (PdfToolMode) -> Unit,
    onShareDocument: (DocumentItem) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onRenameDocument: (String, String) -> Unit,
    onDeleteDocument: (String) -> Unit
) {
    var showPlusSheet by remember { mutableStateOf(false) }

    val tools = remember(strings) {
        listOf(
            ToolTile("open", strings.openPdf, Icons.Filled.FolderOpen, PrimaryBlue),
            ToolTile("pdf2xl", strings.pdfToExcel, Icons.Filled.TableChart, ExcelGreen),
            ToolTile("ocr", strings.ocrToExcel, Icons.Filled.DocumentScanner, Color(0xFF0891B2)),
            ToolTile("xl2pdf", strings.excelToPdf, Icons.Filled.PictureAsPdf, PdfRed),
            ToolTile("edit", strings.editPdf, Icons.Filled.Edit, Color(0xFF7C3AED)),
            ToolTile("word", strings.pdfToWord, Icons.Filled.Article, Color(0xFF2563EB)),
            ToolTile("images", strings.pdfToImages, Icons.Filled.Image, Color(0xFFD97706)),
            ToolTile("create", strings.createPdf, Icons.Filled.NoteAdd, ExcelGreen),
            ToolTile("merge", strings.mergePdf, Icons.Filled.MergeType, PrimaryBlue),
            ToolTile("split", strings.splitPdf, Icons.Filled.ContentCut, Color(0xFFDB2777)),
            ToolTile("compress", strings.compressPdf, Icons.Filled.Compress, Color(0xFF0D9488)),
            ToolTile("rotate", strings.rotatePages, Icons.Filled.RotateRight, Color(0xFF4F46E5)),
            ToolTile("extract", strings.extractPages, Icons.Filled.FileCopy, Color(0xFF059669)),
            ToolTile("delete", strings.deletePages, Icons.Filled.DeleteSweep, PdfRed),
            ToolTile("reorder", strings.reorderPages, Icons.Filled.SwapVert, Color(0xFFEA580C)),
            ToolTile("share", strings.shareFile, Icons.Filled.Share, Color(0xFF334155))
        )
    }

    val favoriteDocs = remember(documents) { documents.filter { it.isFavorite } }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            color = PrimaryBlue,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.size(34.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Filled.PictureAsPdf, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                            }
                        }
                        Spacer(Modifier.width(10.dp))
                        Text(strings.appName, fontWeight = FontWeight.Bold)
                    }
                },
                actions = {
                    IconButton(onClick = onToggleLanguage) {
                        Icon(Icons.Filled.Language, contentDescription = null)
                    }
                    IconButton(onClick = onToggleTheme) {
                        Icon(
                            if (isDarkTheme) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                            contentDescription = null
                        )
                    }
                }
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showPlusSheet = true },
                containerColor = PrimaryBlue,
                contentColor = Color.White
            ) {
                Icon(Icons.Filled.Add, contentDescription = strings.importOrCreate)
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Hero Conversion Banner
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(
                            Brush.linearGradient(
                                colors = listOf(Color(0xFF1E3A8A), Color(0xFF1D4ED8), Color(0xFF059669))
                            )
                        )
                        .padding(18.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = strings.tagline,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = { onOpenPdfToExcel(false) },
                                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = PrimaryBlue),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Icon(Icons.Filled.TableChart, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(strings.pdfToExcel, fontWeight = FontWeight.Bold)
                            }
                            Button(
                                onClick = { onOpenPdfToExcel(true) },
                                colors = ButtonDefaults.buttonColors(containerColor = Color.White.copy(alpha = 0.2f), contentColor = Color.White),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Icon(Icons.Filled.DocumentScanner, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("OCR", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Quick Tools Section
            item {
                Text(
                    text = strings.quickTools,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Spacer(Modifier.height(10.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    tools.chunked(4).forEach { rowTools ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            rowTools.forEach { tool ->
                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(14.dp))
                                        .clickable {
                                            when (tool.id) {
                                                "open" -> documents.firstOrNull()?.let(onOpenDocument) ?: onImportFile()
                                                "pdf2xl" -> onOpenPdfToExcel(false)
                                                "ocr" -> onOpenPdfToExcel(true)
                                                "xl2pdf" -> onOpenExcelToPdf()
                                                "edit" -> onOpenEditor()
                                                "word" -> onOpenPdfTool(PdfToolMode.PDF_TO_WORD)
                                                "images" -> onOpenPdfTool(PdfToolMode.PDF_TO_IMAGES)
                                                "create" -> onOpenPdfTool(PdfToolMode.CREATE)
                                                "merge" -> onOpenPdfTool(PdfToolMode.MERGE)
                                                "split" -> onOpenPdfTool(PdfToolMode.SPLIT)
                                                "compress" -> onOpenPdfTool(PdfToolMode.COMPRESS)
                                                "rotate" -> onOpenPdfTool(PdfToolMode.ROTATE)
                                                "extract" -> onOpenPdfTool(PdfToolMode.EXTRACT)
                                                "delete" -> onOpenPdfTool(PdfToolMode.DELETE)
                                                "reorder" -> onOpenPdfTool(PdfToolMode.REORDER)
                                                "share" -> documents.firstOrNull()?.let(onShareDocument) ?: onImportFile()
                                            }
                                        },
                                    color = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 1.dp,
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(vertical = 12.dp, horizontal = 4.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .background(tool.tint.copy(alpha = 0.13f), RoundedCornerShape(10.dp)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(tool.icon, contentDescription = tool.label, tint = tool.tint, modifier = Modifier.size(20.dp))
                                        }
                                        Spacer(Modifier.height(6.dp))
                                        Text(
                                            text = tool.label,
                                            style = MaterialTheme.typography.labelSmall,
                                            textAlign = TextAlign.Center,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Favorites Section
            if (favoriteDocs.isNotEmpty()) {
                item {
                    Text(
                        text = strings.favorites,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
                items(favoriteDocs.take(3), key = { "fav-${it.id}" }) { doc ->
                    DocumentRowCard(
                        doc = doc,
                        strings = strings,
                        onOpen = { onOpenDocument(doc) },
                        onToggleFavorite = { onToggleFavorite(doc.id) },
                        onShare = { onShareDocument(doc) },
                        onRename = { onRenameDocument(doc.id, it) },
                        onDelete = { onDeleteDocument(doc.id) }
                    )
                }
            }

            // Recent Files Section
            item {
                Text(
                    text = strings.recentFiles,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            }
            if (documents.isEmpty()) {
                item {
                    Text(
                        text = strings.noFilesYet,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                items(documents.take(8), key = { it.id }) { doc ->
                    DocumentRowCard(
                        doc = doc,
                        strings = strings,
                        onOpen = { onOpenDocument(doc) },
                        onToggleFavorite = { onToggleFavorite(doc.id) },
                        onShare = { onShareDocument(doc) },
                        onRename = { onRenameDocument(doc.id, it) },
                        onDelete = { onDeleteDocument(doc.id) }
                    )
                }
            }

            item { Spacer(Modifier.height(68.dp)) }
        }
    }

    if (showPlusSheet) {
        ModalBottomSheet(onDismissRequest = { showPlusSheet = false }) {
            Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                Text(
                    text = strings.importOrCreate,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(bottom = 12.dp)
                )
                ListItem(
                    headlineContent = { Text(strings.importFromDevice) },
                    leadingContent = { Icon(Icons.Filled.FolderOpen, contentDescription = null, tint = PrimaryBlue) },
                    modifier = Modifier.clickable {
                        showPlusSheet = false
                        onImportFile()
                    }
                )
                ListItem(
                    headlineContent = { Text(strings.createNewPdf) },
                    leadingContent = { Icon(Icons.Filled.NoteAdd, contentDescription = null, tint = ExcelGreen) },
                    modifier = Modifier.clickable {
                        showPlusSheet = false
                        onOpenPdfTool(PdfToolMode.CREATE)
                    }
                )
                ListItem(
                    headlineContent = { Text(strings.pdfToExcel) },
                    leadingContent = { Icon(Icons.Filled.TableChart, contentDescription = null, tint = ExcelGreen) },
                    modifier = Modifier.clickable {
                        showPlusSheet = false
                        onOpenPdfToExcel(false)
                    }
                )
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}
