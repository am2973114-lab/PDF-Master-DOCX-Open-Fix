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
import androidx.compose.material.icons.filled.Build
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.PdfToolMode
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.strings.AppStrings

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfToolsScreen(
    mode: PdfToolMode,
    documents: List<DocumentItem>,
    strings: AppStrings,
    selectedDoc: DocumentItem? = null,
    onExecuteTool: (
        primary: DocumentItem?,
        secondary: DocumentItem?,
        title: String,
        body: String,
        pageRange: String,
        rotationDeg: Int
    ) -> Unit,
    onBack: () -> Unit
) {
    val pdfDocs = remember(documents) { documents.filter { it.kind == DocumentKind.PDF } }
    var primaryDoc by remember(pdfDocs, selectedDoc?.id) {
        mutableStateOf(selectedDoc?.takeIf { it.kind == DocumentKind.PDF } ?: pdfDocs.firstOrNull())
    }
    var secondaryDoc by remember(pdfDocs) { mutableStateOf(pdfDocs.getOrNull(1) ?: pdfDocs.firstOrNull()) }
    var titleInput by remember { mutableStateOf("") }
    var bodyInput by remember { mutableStateOf("") }
    var pageRangeInput by remember(mode) { mutableStateOf(if (mode == PdfToolMode.PDF_TO_WORD) "" else "1") }
    var rotationDeg by remember { mutableIntStateOf(90) }

    val screenTitle = when (mode) {
        PdfToolMode.CREATE -> strings.createPdf
        PdfToolMode.MERGE -> strings.mergePdf
        PdfToolMode.SPLIT -> strings.splitPdf
        PdfToolMode.COMPRESS -> strings.compressPdf
        PdfToolMode.ROTATE -> strings.rotatePages
        PdfToolMode.EXTRACT -> strings.extractPages
        PdfToolMode.DELETE -> strings.deletePages
        PdfToolMode.REORDER -> strings.reorderPages
        PdfToolMode.PDF_TO_WORD -> strings.pdfToWord
        PdfToolMode.PDF_TO_IMAGES -> strings.pdfToImages
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(screenTitle, fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = strings.back)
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
            if (mode == PdfToolMode.CREATE) {
                OutlinedTextField(
                    value = titleInput,
                    onValueChange = { titleInput = it },
                    label = { Text("Document Title / عنوان المستند") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = bodyInput,
                    onValueChange = { bodyInput = it },
                    label = { Text("Content / محتوى المستند") },
                    minLines = 6,
                    modifier = Modifier.fillMaxWidth()
                )
            } else {
                Text(strings.selectFile, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                pdfDocs.forEach { doc ->
                    Card(
                        modifier = Modifier.fillMaxWidth().clickable { primaryDoc = doc },
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (doc.id == primaryDoc?.id)
                                MaterialTheme.colorScheme.primaryContainer
                            else MaterialTheme.colorScheme.surface
                        )
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = doc.id == primaryDoc?.id, onClick = { primaryDoc = doc })
                            Spacer(Modifier.width(6.dp))
                            Text("${doc.name} (${doc.pageCount} ${strings.pagesLabel})")
                        }
                    }
                }

                if (mode == PdfToolMode.MERGE && pdfDocs.isNotEmpty()) {
                    Text("Second PDF / الملف الثاني", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    pdfDocs.forEach { doc ->
                        Card(
                            modifier = Modifier.fillMaxWidth().clickable { secondaryDoc = doc },
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = if (doc.id == secondaryDoc?.id)
                                    MaterialTheme.colorScheme.secondaryContainer
                                else MaterialTheme.colorScheme.surface
                            )
                        ) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(selected = doc.id == secondaryDoc?.id, onClick = { secondaryDoc = doc })
                                Spacer(Modifier.width(6.dp))
                                Text(doc.name)
                            }
                        }
                    }
                }

                if (mode == PdfToolMode.PDF_TO_WORD) {
                    Text(
                        strings.pdfToWordHint,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                if (mode in listOf(PdfToolMode.ROTATE, PdfToolMode.EXTRACT, PdfToolMode.DELETE, PdfToolMode.REORDER, PdfToolMode.PDF_TO_WORD)) {
                    OutlinedTextField(
                        value = pageRangeInput,
                        onValueChange = { pageRangeInput = it },
                        label = { Text(strings.pageRangeHint) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                if (mode == PdfToolMode.ROTATE) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(90, 180, 270).forEach { deg ->
                            FilterChip(
                                selected = rotationDeg == deg,
                                onClick = { rotationDeg = deg },
                                label = { Text("${deg}°") }
                            )
                        }
                    }
                }
            }

            Button(
                onClick = {
                    onExecuteTool(primaryDoc, secondaryDoc, titleInput, bodyInput, pageRangeInput, rotationDeg)
                },
                enabled = mode == PdfToolMode.CREATE || primaryDoc != null,
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue, contentColor = Color.White),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(52.dp)
            ) {
                Icon(Icons.Filled.Build, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(strings.executeTool, fontWeight = FontWeight.Bold)
            }
        }
    }
}
