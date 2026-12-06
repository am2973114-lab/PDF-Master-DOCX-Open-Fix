package com.pdfmaster.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.TableChart
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.model.ConversionProgress
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.ExcelGreen
import com.pdfmaster.app.model.PdfRed
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.strings.AppStrings

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfToExcelScreen(
    documents: List<DocumentItem>,
    selectedDoc: DocumentItem?,
    initialUseOcr: Boolean,
    progress: ConversionProgress,
    errorMessage: String?,
    strings: AppStrings,
    onSelectDoc: (DocumentItem) -> Unit,
    onImportFile: () -> Unit,
    onStartConvert: (doc: DocumentItem, pageRange: String, useOcr: Boolean) -> Unit,
    onCancelConvert: () -> Unit,
    onDismissError: () -> Unit,
    onBack: () -> Unit
) {
    val eligibleDocs = remember(documents) {
        documents.filter { it.kind == DocumentKind.PDF || it.kind == DocumentKind.IMAGE }
    }
    val currentDoc = selectedDoc?.takeIf { it.kind == DocumentKind.PDF || it.kind == DocumentKind.IMAGE }
        ?: eligibleDocs.firstOrNull()

    var pageRange by remember(currentDoc?.id) { mutableStateOf("") }
    var useOcr by remember(initialUseOcr) { mutableStateOf(initialUseOcr) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(if (useOcr) strings.ocrToExcel else strings.pdfToExcel, fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = strings.back)
                    }
                },
                actions = {
                    IconButton(onClick = onImportFile) {
                        Icon(Icons.Filled.FolderOpen, contentDescription = strings.importFromDevice)
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // File picker card
            Text(strings.selectFile, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (eligibleDocs.isEmpty()) {
                OutlinedButton(onClick = onImportFile, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.FolderOpen, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(strings.importFromDevice)
                }
            } else {
                eligibleDocs.take(6).forEach { doc ->
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onSelectDoc(doc) },
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (doc.id == currentDoc?.id)
                                MaterialTheme.colorScheme.primaryContainer
                            else MaterialTheme.colorScheme.surface
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(selected = doc.id == currentDoc?.id, onClick = { onSelectDoc(doc) })
                            Spacer(Modifier.width(6.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(doc.name, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                Text(
                                    "${doc.kind.name} • ${doc.pageCount} ${strings.pagesLabel}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }

            if (currentDoc != null && currentDoc.kind == DocumentKind.PDF) {
                OutlinedTextField(
                    value = pageRange,
                    onValueChange = { pageRange = it },
                    label = { Text(strings.pageRangeHint) },
                    placeholder = { Text("1-${currentDoc.pageCount}") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            // OCR Mode Card
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Filled.DocumentScanner, contentDescription = null, tint = PrimaryBlue)
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(strings.ocrMode, fontWeight = FontWeight.SemiBold)
                        Text(
                            strings.autoTableDetect,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(checked = useOcr, onCheckedChange = { useOcr = it })
                }
            }
            Text(
                strings.ocrModeHint,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            // Progress panel
            if (progress.isRunning) {
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(progress.stageMessage, fontWeight = FontWeight.SemiBold)
                            Text("${progress.percent}%", fontWeight = FontWeight.Bold)
                        }
                        LinearProgressIndicator(
                            progress = { (progress.percent / 100f).coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth().height(8.dp)
                        )
                        TextButton(onClick = onCancelConvert, modifier = Modifier.align(Alignment.End)) {
                            Text(strings.cancel, color = PdfRed)
                        }
                    }
                }
            }

            // Error Recovery Panel
            if (!errorMessage.isNullOrBlank() && currentDoc != null) {
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = PdfRed.copy(alpha = 0.1f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.ErrorOutline, contentDescription = null, tint = PdfRed)
                            Spacer(Modifier.width(8.dp))
                            Text(errorMessage, color = PdfRed, fontWeight = FontWeight.Bold)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    onDismissError()
                                    onStartConvert(currentDoc, pageRange, useOcr)
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text(strings.retry) }
                            Button(
                                onClick = {
                                    useOcr = true
                                    onDismissError()
                                    onStartConvert(currentDoc, pageRange, true)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = ExcelGreen, contentColor = Color.White),
                                modifier = Modifier.weight(1f)
                            ) { Text(strings.useOcrInstead) }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    pageRange = ""
                                    onDismissError()
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text(strings.chooseOtherPages) }
                            TextButton(
                                onClick = onDismissError,
                                modifier = Modifier.weight(1f)
                            ) { Text(strings.cancel) }
                        }
                    }
                }
            }

            Button(
                onClick = {
                    currentDoc?.let { onStartConvert(it, pageRange, useOcr) }
                },
                enabled = currentDoc != null && !progress.isRunning,
                colors = ButtonDefaults.buttonColors(containerColor = ExcelGreen, contentColor = Color.White),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(52.dp)
            ) {
                Icon(Icons.Filled.TableChart, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(strings.convertNow, fontWeight = FontWeight.Bold)
            }
        }
    }
}
