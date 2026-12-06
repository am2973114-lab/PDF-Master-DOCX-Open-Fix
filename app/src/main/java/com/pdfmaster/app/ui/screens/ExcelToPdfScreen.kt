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
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.engine.excel.XlsxEngine
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.MarginSize
import com.pdfmaster.app.model.PageOrientation
import com.pdfmaster.app.model.PaperSizeOption
import com.pdfmaster.app.model.PdfRed
import com.pdfmaster.app.ui.strings.AppStrings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExcelToPdfScreen(
    documents: List<DocumentItem>,
    selectedDoc: DocumentItem?,
    strings: AppStrings,
    onSelectDoc: (DocumentItem) -> Unit,
    onImportFile: () -> Unit,
    onExportPdf: (
        doc: DocumentItem,
        selectedSheets: List<Int>,
        paperSize: PaperSizeOption,
        orientation: PageOrientation,
        margin: MarginSize
    ) -> Unit,
    onBack: () -> Unit
) {
    val excelDocs = remember(documents) { documents.filter { it.kind == DocumentKind.XLSX } }
    val currentDoc = selectedDoc?.takeIf { it.kind == DocumentKind.XLSX } ?: excelDocs.firstOrNull()

    var sheetNames by remember { mutableStateOf<List<String>>(emptyList()) }
    var selectedSheetIndices by remember { mutableStateOf<Set<Int>>(setOf(0)) }
    var paperSize by remember { mutableStateOf(PaperSizeOption.A4) }
    var orientation by remember { mutableStateOf(PageOrientation.PORTRAIT) }
    var margin by remember { mutableStateOf(MarginSize.NORMAL) }

    LaunchedEffect(currentDoc?.id) {
        if (currentDoc != null) {
            val wb = withContext(Dispatchers.IO) {
                runCatching { XlsxEngine.readXlsx(File(currentDoc.filePath)) }.getOrNull()
            }
            sheetNames = wb?.sheets?.map { it.name }.orEmpty()
            selectedSheetIndices = sheetNames.indices.toSet()
        } else {
            sheetNames = emptyList()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(strings.excelToPdf, fontWeight = FontWeight.Bold) },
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
            Text(strings.selectFile, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (excelDocs.isEmpty()) {
                OutlinedButton(onClick = onImportFile, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.FolderOpen, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(strings.importFromDevice)
                }
            } else {
                excelDocs.forEach { doc ->
                    Card(
                        modifier = Modifier.fillMaxWidth().clickable { onSelectDoc(doc) },
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (doc.id == currentDoc?.id)
                                MaterialTheme.colorScheme.primaryContainer
                            else MaterialTheme.colorScheme.surface
                        )
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = doc.id == currentDoc?.id, onClick = { onSelectDoc(doc) })
                            Spacer(Modifier.width(6.dp))
                            Text(doc.name, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            if (sheetNames.isNotEmpty()) {
                Text(strings.selectSheets, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                sheetNames.forEachIndexed { idx, name ->
                    val checked = selectedSheetIndices.contains(idx)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                selectedSheetIndices = if (checked && selectedSheetIndices.size > 1) {
                                    selectedSheetIndices - idx
                                } else {
                                    selectedSheetIndices + idx
                                }
                            },
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(checked = checked, onCheckedChange = {
                            selectedSheetIndices = if (checked && selectedSheetIndices.size > 1) {
                                selectedSheetIndices - idx
                            } else {
                                selectedSheetIndices + idx
                            }
                        })
                        Text(name)
                    }
                }
            }

            // Paper Size
            Text(strings.paperSize, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PaperSizeOption.entries.forEach { opt ->
                    FilterChip(
                        selected = paperSize == opt,
                        onClick = { paperSize = opt },
                        label = { Text(opt.label) }
                    )
                }
            }

            // Orientation
            Text(strings.orientation, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = orientation == PageOrientation.PORTRAIT,
                    onClick = { orientation = PageOrientation.PORTRAIT },
                    label = { Text(strings.portrait) }
                )
                FilterChip(
                    selected = orientation == PageOrientation.LANDSCAPE,
                    onClick = { orientation = PageOrientation.LANDSCAPE },
                    label = { Text(strings.landscape) }
                )
            }

            // Margins
            Text(strings.margins, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = margin == MarginSize.NARROW,
                    onClick = { margin = MarginSize.NARROW },
                    label = { Text(strings.narrow) }
                )
                FilterChip(
                    selected = margin == MarginSize.NORMAL,
                    onClick = { margin = MarginSize.NORMAL },
                    label = { Text(strings.normal) }
                )
                FilterChip(
                    selected = margin == MarginSize.WIDE,
                    onClick = { margin = MarginSize.WIDE },
                    label = { Text(strings.wide) }
                )
            }

            Button(
                onClick = {
                    currentDoc?.let {
                        onExportPdf(it, selectedSheetIndices.sorted(), paperSize, orientation, margin)
                    }
                },
                enabled = currentDoc != null,
                colors = ButtonDefaults.buttonColors(containerColor = PdfRed, contentColor = Color.White),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(52.dp)
            ) {
                Icon(Icons.Filled.PictureAsPdf, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(strings.exportPdf, fontWeight = FontWeight.Bold)
            }
        }
    }
}
