package com.pdfmaster.app.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.TableChart
import androidx.compose.material.icons.filled.TextFields
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.BottomAppBar
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.engine.pdf.PdfEngine
import com.pdfmaster.app.engine.pdf.PdfTextParser
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.ExcelGreen
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.strings.AppStrings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfReaderScreen(
    doc: DocumentItem?,
    strings: AppStrings,
    onOpenEditor: () -> Unit,
    onOpenPdfToExcel: () -> Unit,
    onOpenPdfToWord: () -> Unit,
    onShareFile: (DocumentItem) -> Unit,
    onShowMessage: (String) -> Unit,
    onBack: () -> Unit
) {
    if (doc == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(strings.noFilesYet) }
        return
    }

    val clipboard = LocalClipboardManager.current
    var currentPage by remember(doc.id) { mutableIntStateOf(1) }
    var totalPages by remember(doc.id) { mutableIntStateOf(doc.pageCount.coerceAtLeast(1)) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var rotationDeg by remember(doc.id) { mutableIntStateOf(0) }
    var pageBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var isLoading by remember { mutableStateOf(true) }

    var showSearch by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var showTextDialog by remember { mutableStateOf(false) }
    var pagesText by remember(doc.id) { mutableStateOf<List<List<String>>>(emptyList()) }

    LaunchedEffect(doc.id) {
        val file = File(doc.filePath)
        totalPages = PdfEngine.getPageCount(file).coerceAtLeast(1)
        pagesText = withContext(Dispatchers.IO) { PdfTextParser.extractAllPagesLines(file, totalPages) }
    }

    LaunchedEffect(doc.id, currentPage, rotationDeg) {
        isLoading = true
        pageBitmap = PdfEngine.renderPageBitmap(
            pdfFile = File(doc.filePath),
            pageIndex0 = (currentPage - 1).coerceAtLeast(0),
            targetWidthPx = 1120,
            rotationDeg = rotationDeg
        )
        isLoading = false
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(doc.name, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = strings.back)
                    }
                },
                actions = {
                    IconButton(onClick = { showSearch = !showSearch }) {
                        Icon(Icons.Filled.Search, contentDescription = strings.searchInPdf)
                    }
                    IconButton(onClick = { showTextDialog = true }) {
                        Icon(Icons.Filled.TextFields, contentDescription = strings.extractedText)
                    }
                    IconButton(onClick = onOpenEditor) {
                        Icon(Icons.Filled.Edit, contentDescription = strings.editPdf, tint = PrimaryBlue)
                    }
                    IconButton(onClick = onOpenPdfToExcel) {
                        Icon(Icons.Filled.TableChart, contentDescription = strings.pdfToExcel, tint = ExcelGreen)
                    }
                    IconButton(onClick = onOpenPdfToWord) {
                        Icon(Icons.Filled.Description, contentDescription = strings.pdfToWord, tint = PrimaryBlue)
                    }
                }
            )
        },
        bottomBar = {
            BottomAppBar {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { if (currentPage > 1) currentPage-- }, enabled = currentPage > 1) {
                            Icon(Icons.Filled.ChevronLeft, contentDescription = null)
                        }
                        Text("$currentPage / $totalPages", fontWeight = FontWeight.Bold)
                        IconButton(onClick = { if (currentPage < totalPages) currentPage++ }, enabled = currentPage < totalPages) {
                            Icon(Icons.Filled.ChevronRight, contentDescription = null)
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { zoom = (zoom - 0.25f).coerceAtLeast(0.75f) }) {
                            Icon(Icons.Filled.ZoomOut, contentDescription = null)
                        }
                        Text("${(zoom * 100).toInt()}%", style = MaterialTheme.typography.labelMedium)
                        IconButton(onClick = { zoom = (zoom + 0.25f).coerceAtMost(3f) }) {
                            Icon(Icons.Filled.ZoomIn, contentDescription = null)
                        }
                        IconButton(onClick = { rotationDeg = (rotationDeg + 90) % 360 }) {
                            Icon(Icons.Filled.RotateRight, contentDescription = strings.rotate90)
                        }
                        IconButton(onClick = { onShareFile(doc) }) {
                            Icon(Icons.Filled.Share, contentDescription = strings.shareFile)
                        }
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            if (showSearch) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { q ->
                            searchQuery = q
                            if (q.isNotBlank()) {
                                val matchIdx = pagesText.indexOfFirst { lines ->
                                    lines.any { it.contains(q.trim(), ignoreCase = true) }
                                }
                                if (matchIdx >= 0) currentPage = matchIdx + 1
                            }
                        },
                        placeholder = { Text(strings.searchInPdf) },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .pointerInput(Unit) {
                        detectTransformGestures { _, _, zoomChange, _ ->
                            zoom = (zoom * zoomChange).coerceIn(0.75f, 3.5f)
                        }
                    },
                contentAlignment = Alignment.Center
            ) {
                val bmp = pageBitmap
                if (isLoading) {
                    CircularProgressIndicator()
                } else if (bmp != null) {
                    Surface(
                        shadowElevation = 6.dp,
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier
                            .padding(12.dp)
                            .graphicsLayer(scaleX = zoom, scaleY = zoom)
                            .clip(RoundedCornerShape(8.dp))
                    ) {
                        Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = "Page $currentPage",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }

    if (showTextDialog) {
        val currentText = pagesText.getOrNull(currentPage - 1)?.joinToString("\n").orEmpty()
            .ifBlank { "No text layer detected on page $currentPage." }
        AlertDialog(
            onDismissRequest = { showTextDialog = false },
            title = { Text("${strings.extractedText} ($currentPage/$totalPages)") },
            text = {
                Column(modifier = Modifier.height(260.dp).verticalScroll(rememberScrollState())) {
                    Text(currentText, style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    clipboard.setText(AnnotatedString(currentText))
                    onShowMessage(strings.copyAll)
                    showTextDialog = false
                }) {
                    Icon(Icons.Filled.ContentCopy, contentDescription = null)
                    Spacer(Modifier.width(4.dp))
                    Text(strings.copyAll)
                }
            },
            dismissButton = {
                TextButton(onClick = { showTextDialog = false }) { Text(strings.cancel) }
            }
        )
    }
}
