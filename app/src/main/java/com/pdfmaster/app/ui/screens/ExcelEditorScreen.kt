package com.pdfmaster.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Download
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.model.ExcelGreen
import com.pdfmaster.app.model.ExcelWorkbookData
import com.pdfmaster.app.model.PdfRed
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.strings.AppStrings

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExcelEditorScreen(
    workbook: ExcelWorkbookData?,
    strings: AppStrings,
    onUpdateCell: (sheetIdx: Int, rowIdx: Int, colIdx: Int, value: String) -> Unit,
    onUpdateHeader: (sheetIdx: Int, colIdx: Int, header: String) -> Unit,
    onAddRow: (sheetIdx: Int) -> Unit,
    onDeleteRow: (sheetIdx: Int, rowIdx: Int) -> Unit,
    onAddColumn: (sheetIdx: Int) -> Unit,
    onDeleteColumn: (sheetIdx: Int, colIdx: Int) -> Unit,
    onSwapColumns: (sheetIdx: Int, colA: Int, colB: Int) -> Unit,
    onExportXlsx: () -> Unit,
    onBack: () -> Unit
) {
    var activeSheetIdx by remember(workbook?.fileName) { mutableIntStateOf(0) }
    var selectedRowIdx by remember { mutableIntStateOf(0) }
    var selectedColIdx by remember { mutableIntStateOf(0) }
    var editingTarget by remember { mutableStateOf<Triple<Boolean, Int, Int>?>(null) }
    var editText by remember { mutableStateOf("") }

    val safeSheetIdx = activeSheetIdx.coerceIn(0, ((workbook?.sheets?.size ?: 1) - 1).coerceAtLeast(0))
    val activeSheet = workbook?.sheets?.getOrNull(safeSheetIdx)

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        workbook?.fileName ?: strings.previewWorkbook,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = strings.back)
                    }
                },
                actions = {
                    Button(
                        onClick = onExportXlsx,
                        colors = ButtonDefaults.buttonColors(containerColor = ExcelGreen, contentColor = Color.White),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Icon(Icons.Filled.Download, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text(strings.exportXlsx, fontWeight = FontWeight.Bold)
                    }
                }
            )
        }
    ) { padding ->
        if (workbook == null || activeSheet == null) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                Text(strings.noFilesYet)
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Sheet selector tabs
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                workbook.sheets.forEachIndexed { idx, sheet ->
                    FilterChip(
                        selected = idx == safeSheetIdx,
                        onClick = { activeSheetIdx = idx; selectedRowIdx = 0; selectedColIdx = 0 },
                        label = { Text(sheet.name) }
                    )
                }
            }

            // Table editing toolbar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                AssistChip(onClick = { onAddRow(safeSheetIdx) }, label = { Text(strings.addRow) })
                AssistChip(onClick = { onAddColumn(safeSheetIdx) }, label = { Text(strings.addColumn) })
                AssistChip(
                    onClick = { onDeleteRow(safeSheetIdx, selectedRowIdx) },
                    label = { Text(strings.deleteRow, color = PdfRed) }
                )
                AssistChip(
                    onClick = { onDeleteColumn(safeSheetIdx, selectedColIdx) },
                    label = { Text(strings.deleteColumn, color = PdfRed) }
                )
                AssistChip(
                    onClick = {
                        val nextCol = (selectedColIdx + 1) % activeSheet.headers.size.coerceAtLeast(1)
                        onSwapColumns(safeSheetIdx, selectedColIdx, nextCol)
                        selectedColIdx = nextCol
                    },
                    label = { Text(strings.moveColLeft) }
                )
            }

            val hScroll = rememberScrollState()
            val colWidth = 126.dp

            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 12.dp, vertical = 8.dp)
            ) {
                // Header row
                item {
                    Row(modifier = Modifier.horizontalScroll(hScroll)) {
                        Box(
                            modifier = Modifier
                                .width(42.dp)
                                .height(42.dp)
                                .background(PrimaryBlue)
                                .border(0.5.dp, Color.White.copy(alpha = 0.4f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("#", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                        activeSheet.headers.forEachIndexed { cIdx, header ->
                            val isSelCol = cIdx == selectedColIdx
                            Box(
                                modifier = Modifier
                                    .width(colWidth)
                                    .height(42.dp)
                                    .background(if (isSelCol) Color(0xFF1E3A8A) else PrimaryBlue)
                                    .border(0.5.dp, Color.White.copy(alpha = 0.4f))
                                    .clickable {
                                        selectedColIdx = cIdx
                                        editingTarget = Triple(true, -1, cIdx)
                                        editText = header
                                    }
                                    .padding(horizontal = 8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = header,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }

                // Data rows
                itemsIndexed(activeSheet.rows) { rIdx, row ->
                    val isSelRow = rIdx == selectedRowIdx
                    Row(modifier = Modifier.horizontalScroll(hScroll)) {
                        Box(
                            modifier = Modifier
                                .width(42.dp)
                                .height(42.dp)
                                .background(
                                    if (isSelRow) MaterialTheme.colorScheme.primaryContainer
                                    else MaterialTheme.colorScheme.surfaceVariant
                                )
                                .border(0.5.dp, MaterialTheme.colorScheme.outline)
                                .clickable { selectedRowIdx = rIdx },
                            contentAlignment = Alignment.Center
                        ) {
                            Text("${rIdx + 1}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                        }

                        activeSheet.headers.indices.forEach { cIdx ->
                            val cellText = row.getOrNull(cIdx)?.raw.orEmpty()
                            val isSelCell = isSelRow && cIdx == selectedColIdx
                            Box(
                                modifier = Modifier
                                    .width(colWidth)
                                    .height(42.dp)
                                    .background(
                                        when {
                                            isSelCell -> MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f)
                                            rIdx % 2 == 1 -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
                                            else -> MaterialTheme.colorScheme.surface
                                        }
                                    )
                                    .border(
                                        width = if (isSelCell) 1.5.dp else 0.5.dp,
                                        color = if (isSelCell) PrimaryBlue else MaterialTheme.colorScheme.outline
                                    )
                                    .clickable {
                                        selectedRowIdx = rIdx
                                        selectedColIdx = cIdx
                                        editingTarget = Triple(false, rIdx, cIdx)
                                        editText = cellText
                                    }
                                    .padding(horizontal = 8.dp),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                Text(
                                    text = cellText,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    editingTarget?.let { (isHeader, rIdx, cIdx) ->
        AlertDialog(
            onDismissRequest = { editingTarget = null },
            title = { Text(if (isHeader) "Edit Header" else "Edit Cell (R${rIdx + 1}, C${cIdx + 1})") },
            text = {
                OutlinedTextField(
                    value = editText,
                    onValueChange = { editText = it },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (isHeader) onUpdateHeader(safeSheetIdx, cIdx, editText)
                    else onUpdateCell(safeSheetIdx, rIdx, cIdx, editText)
                    editingTarget = null
                }) { Text(strings.save) }
            },
            dismissButton = {
                TextButton(onClick = { editingTarget = null }) { Text(strings.cancel) }
            }
        )
    }
}
