package com.pdfmaster.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Sort
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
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
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.DocumentKind
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.components.DocumentRowCard
import com.pdfmaster.app.ui.strings.AppStrings
import com.pdfmaster.app.viewmodel.FileFilterTab
import com.pdfmaster.app.viewmodel.FileSortMode

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FileManagerScreen(
    documents: List<DocumentItem>,
    searchQuery: String,
    filterTab: FileFilterTab,
    sortMode: FileSortMode,
    strings: AppStrings,
    onSearchChange: (String) -> Unit,
    onFilterChange: (FileFilterTab) -> Unit,
    onSortChange: (FileSortMode) -> Unit,
    onImportFile: () -> Unit,
    onOpenDocument: (DocumentItem) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onShareDocument: (DocumentItem) -> Unit,
    onRenameDocument: (String, String) -> Unit,
    onDeleteDocument: (String) -> Unit
) {
    var sortMenuOpen by remember { mutableStateOf(false) }

    val filteredDocs = remember(documents, searchQuery, filterTab, sortMode) {
        val byTab = when (filterTab) {
            FileFilterTab.RECENT -> documents
            FileFilterTab.PDF -> documents.filter { it.kind == DocumentKind.PDF }
            FileFilterTab.EXCEL -> documents.filter { it.kind == DocumentKind.XLSX }
            FileFilterTab.CONVERTED -> documents.filter { it.isConverted }
            FileFilterTab.FAVORITES -> documents.filter { it.isFavorite }
        }
        val byQuery = if (searchQuery.isBlank()) byTab else {
            byTab.filter { it.name.contains(searchQuery.trim(), ignoreCase = true) }
        }
        when (sortMode) {
            FileSortMode.DATE -> byQuery.sortedByDescending { it.updatedAt }
            FileSortMode.NAME -> byQuery.sortedBy { it.name.lowercase() }
            FileSortMode.SIZE -> byQuery.sortedByDescending { it.sizeBytes }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(strings.fileManager, fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = { sortMenuOpen = true }) {
                        Icon(Icons.Filled.Sort, contentDescription = null)
                    }
                    DropdownMenu(expanded = sortMenuOpen, onDismissRequest = { sortMenuOpen = false }) {
                        DropdownMenuItem(
                            text = { Text(strings.sortDate) },
                            onClick = { sortMenuOpen = false; onSortChange(FileSortMode.DATE) }
                        )
                        DropdownMenuItem(
                            text = { Text(strings.sortName) },
                            onClick = { sortMenuOpen = false; onSortChange(FileSortMode.NAME) }
                        )
                        DropdownMenuItem(
                            text = { Text(strings.sortSize) },
                            onClick = { sortMenuOpen = false; onSortChange(FileSortMode.SIZE) }
                        )
                    }
                }
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = onImportFile,
                containerColor = PrimaryBlue,
                contentColor = Color.White
            ) {
                Icon(Icons.Filled.Add, contentDescription = strings.importFromDevice)
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text(strings.searchPlaceholder) },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val tabs = listOf(
                    FileFilterTab.RECENT to strings.filterAll,
                    FileFilterTab.PDF to strings.filterPdf,
                    FileFilterTab.EXCEL to strings.filterExcel,
                    FileFilterTab.CONVERTED to strings.filterConverted,
                    FileFilterTab.FAVORITES to strings.filterFavorites
                )
                tabs.forEach { (tab, label) ->
                    FilterChip(
                        selected = filterTab == tab,
                        onClick = { onFilterChange(tab) },
                        label = { Text(label) }
                    )
                }
            }

            Spacer(Modifier.height(8.dp))

            if (filteredDocs.isEmpty()) {
                Column(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(strings.noFilesYet, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(filteredDocs, key = { it.id }) { doc ->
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
            }
        }
    }
}
