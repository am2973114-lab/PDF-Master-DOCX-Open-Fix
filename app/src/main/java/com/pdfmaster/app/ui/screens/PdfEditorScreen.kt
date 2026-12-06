package com.pdfmaster.app.ui.screens

import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Paint as AndroidPaint
import android.graphics.Path as AndroidPath
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Circle
import androidx.compose.material.icons.filled.CropSquare
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.FormatBold
import androidx.compose.material.icons.filled.FormatItalic
import androidx.compose.material.icons.filled.FormatUnderlined
import androidx.compose.material.icons.filled.Highlight
import androidx.compose.material.icons.filled.Redo
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.StickyNote2
import androidx.compose.material.icons.filled.StrikethroughS
import androidx.compose.material.icons.filled.TextFields
import androidx.compose.material.icons.filled.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.pdfmaster.app.engine.pdf.PdfEngine
import com.pdfmaster.app.model.AnnotationType
import com.pdfmaster.app.model.DocumentItem
import com.pdfmaster.app.model.ExcelGreen
import com.pdfmaster.app.model.NormalizedPoint
import com.pdfmaster.app.model.PdfAnnotation
import com.pdfmaster.app.model.PrimaryBlue
import com.pdfmaster.app.ui.strings.AppStrings
import java.io.File
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfEditorScreen(
    doc: DocumentItem?,
    annotations: List<PdfAnnotation>,
    strings: AppStrings,
    onAddAnnotation: (PdfAnnotation) -> Unit,
    onUndo: () -> Unit,
    onRedo: () -> Unit,
    onSaveSignatureBitmap: (Bitmap) -> String,
    onSavePdf: (DocumentItem) -> Unit,
    onBack: () -> Unit
) {
    if (doc == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(strings.noFilesYet) }
        return
    }

    var currentPage by remember(doc.id) { mutableIntStateOf(1) }
    var totalPages by remember(doc.id) { mutableIntStateOf(doc.pageCount.coerceAtLeast(1)) }
    var pageBitmap by remember { mutableStateOf<Bitmap?>(null) }

    var activeTool by remember { mutableStateOf(AnnotationType.TEXT) }
    var activeColor by remember { mutableStateOf(PrimaryBlue) }
    var textSize by remember { mutableFloatStateOf(16f) }
    var isBold by remember { mutableStateOf(false) }
    var isItalic by remember { mutableStateOf(false) }
    var isUnderline by remember { mutableStateOf(false) }

    // Interactive drag draft
    var dragStart by remember { mutableStateOf<Offset?>(null) }
    var dragEnd by remember { mutableStateOf<Offset?>(null) }
    val activePenPoints = remember { mutableStateListOf<NormalizedPoint>() }

    // Modals for Text/Note & Signature
    var pendingTextOffset by remember { mutableStateOf<Offset?>(null) }
    var textInput by remember { mutableStateOf("") }
    var showSignatureModal by remember { mutableStateOf(false) }

    LaunchedEffect(doc.id) {
        totalPages = PdfEngine.getPageCount(File(doc.filePath)).coerceAtLeast(1)
    }

    LaunchedEffect(doc.id, currentPage) {
        pageBitmap = PdfEngine.renderPageBitmap(File(doc.filePath), (currentPage - 1).coerceAtLeast(0), 1080)
    }

    val palette = listOf(
        PrimaryBlue,
        Color(0xFFDC2626),
        Color(0xFF059669),
        Color(0xFFFACC15),
        Color(0xFF0F172A)
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("${strings.editPdf}: ${doc.name}", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = strings.back)
                    }
                },
                actions = {
                    IconButton(onClick = onUndo) { Icon(Icons.Filled.Undo, contentDescription = strings.undo) }
                    IconButton(onClick = onRedo) { Icon(Icons.Filled.Redo, contentDescription = strings.redo) }
                    Button(
                        onClick = { onSavePdf(doc) },
                        colors = ButtonDefaults.buttonColors(containerColor = ExcelGreen, contentColor = Color.White),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(strings.saveEditedPdf, fontWeight = FontWeight.Bold)
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            // Tool selector bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                val tools = listOf(
                    AnnotationType.TEXT to Icons.Filled.TextFields,
                    AnnotationType.HIGHLIGHT to Icons.Filled.Highlight,
                    AnnotationType.UNDERLINE to Icons.Filled.FormatUnderlined,
                    AnnotationType.STRIKE to Icons.Filled.StrikethroughS,
                    AnnotationType.PEN to Icons.Filled.Draw,
                    AnnotationType.RECT to Icons.Filled.CropSquare,
                    AnnotationType.CIRCLE to Icons.Filled.Circle,
                    AnnotationType.ARROW to Icons.Filled.ArrowForward,
                    AnnotationType.NOTE to Icons.Filled.StickyNote2
                )
                tools.forEach { (tool, icon) ->
                    FilterChip(
                        selected = activeTool == tool,
                        onClick = { activeTool = tool },
                        label = { Text(tool.name.lowercase().replaceFirstChar { it.uppercase() }) },
                        leadingIcon = { Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp)) }
                    )
                }
                FilterChip(
                    selected = activeTool == AnnotationType.SIGNATURE,
                    onClick = { showSignatureModal = true },
                    label = { Text(strings.addSignature) }
                )
            }

            Text(
                strings.editPdfHint,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            // Text styling + Color row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                palette.forEach { c ->
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(CircleShape)
                            .background(c)
                            .border(
                                width = if (activeColor == c) 2.5.dp else 1.dp,
                                color = if (activeColor == c) MaterialTheme.colorScheme.onBackground else Color.LightGray,
                                shape = CircleShape
                            )
                            .clickable { activeColor = c }
                    )
                }
                Spacer(Modifier.width(8.dp))
                IconButton(onClick = { isBold = !isBold }) {
                    Icon(Icons.Filled.FormatBold, contentDescription = null, tint = if (isBold) PrimaryBlue else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { isItalic = !isItalic }) {
                    Icon(Icons.Filled.FormatItalic, contentDescription = null, tint = if (isItalic) PrimaryBlue else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { isUnderline = !isUnderline }) {
                    Icon(Icons.Filled.FormatUnderlined, contentDescription = null, tint = if (isUnderline) PrimaryBlue else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                TextButton(onClick = { textSize = if (textSize >= 24f) 12f else textSize + 4f }) {
                    Text("${textSize.toInt()}pt", fontWeight = FontWeight.Bold)
                }
            }

            // Page switcher
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = { if (currentPage > 1) currentPage-- }, enabled = currentPage > 1) {
                    Icon(Icons.Filled.ChevronLeft, contentDescription = null)
                }
                Text("$currentPage / $totalPages", fontWeight = FontWeight.Bold)
                IconButton(onClick = { if (currentPage < totalPages) currentPage++ }, enabled = currentPage < totalPages) {
                    Icon(Icons.Filled.ChevronRight, contentDescription = null)
                }
            }

            // Interactive Page Canvas
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.surfaceVariant)
                    .padding(12.dp),
                contentAlignment = Alignment.Center
            ) {
                val bmp = pageBitmap
                if (bmp != null) {
                    val aspect = bmp.width.toFloat() / bmp.height.coerceAtLeast(1).toFloat()
                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(aspect)
                            .background(Color.White)
                    ) {
                        Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = null,
                            contentScale = ContentScale.FillBounds,
                            modifier = Modifier.fillMaxSize()
                        )

                        val pageAnns = annotations.filter { it.pageNumber == currentPage }
                        Canvas(
                            modifier = Modifier
                                .fillMaxSize()
                                .pointerInput(activeTool, currentPage, activeColor, textSize, isBold, isItalic, isUnderline) {
                                    detectTapGestures { pos ->
                                        if (activeTool == AnnotationType.TEXT || activeTool == AnnotationType.NOTE) {
                                            pendingTextOffset = Offset(
                                                (pos.x / size.width).coerceIn(0.02f, 0.85f),
                                                (pos.y / size.height).coerceIn(0.02f, 0.9f)
                                            )
                                            textInput = ""
                                        }
                                    }
                                }
                                .pointerInput(activeTool, currentPage, activeColor) {
                                    detectDragGestures(
                                        onDragStart = { start ->
                                            if (activeTool == AnnotationType.PEN) {
                                                activePenPoints.clear()
                                                activePenPoints.add(
                                                    NormalizedPoint(
                                                        (start.x / size.width).coerceIn(0f, 1f),
                                                        (start.y / size.height).coerceIn(0f, 1f)
                                                    )
                                                )
                                            } else if (activeTool != AnnotationType.TEXT && activeTool != AnnotationType.NOTE) {
                                                dragStart = start
                                                dragEnd = start
                                            }
                                        },
                                        onDrag = { change, _ ->
                                            change.consume()
                                            if (activeTool == AnnotationType.PEN) {
                                                activePenPoints.add(
                                                    NormalizedPoint(
                                                        (change.position.x / size.width).coerceIn(0f, 1f),
                                                        (change.position.y / size.height).coerceIn(0f, 1f)
                                                    )
                                                )
                                            } else {
                                                dragEnd = change.position
                                            }
                                        },
                                        onDragEnd = {
                                            if (activeTool == AnnotationType.PEN && activePenPoints.size >= 2) {
                                                onAddAnnotation(
                                                    PdfAnnotation(
                                                        id = "ann-${System.currentTimeMillis()}",
                                                        pageNumber = currentPage,
                                                        type = AnnotationType.PEN,
                                                        x = 0f, y = 0f, width = 1f, height = 1f,
                                                        colorArgb = activeColor.toArgb(),
                                                        strokeWidth = 4f,
                                                        points = activePenPoints.toList()
                                                    )
                                                )
                                                activePenPoints.clear()
                                            } else {
                                                val s = dragStart
                                                val e = dragEnd
                                                if (s != null && e != null) {
                                                    val nx = minOf(s.x, e.x) / size.width
                                                    val ny = minOf(s.y, e.y) / size.height
                                                    val nw = (abs(e.x - s.x) / size.width).coerceAtLeast(0.04f)
                                                    val nh = (abs(e.y - s.y) / size.height).coerceAtLeast(0.025f)
                                                    onAddAnnotation(
                                                        PdfAnnotation(
                                                            id = "ann-${System.currentTimeMillis()}",
                                                            pageNumber = currentPage,
                                                            type = activeTool,
                                                            x = nx,
                                                            y = ny,
                                                            width = nw,
                                                            height = nh,
                                                            colorArgb = activeColor.toArgb(),
                                                            strokeWidth = 4f
                                                        )
                                                    )
                                                }
                                            }
                                            dragStart = null
                                            dragEnd = null
                                        }
                                    )
                                }
                        ) {
                            pageAnns.forEach { ann ->
                                val px = ann.x * size.width
                                val py = ann.y * size.height
                                val pw = ann.width * size.width
                                val ph = ann.height * size.height
                                val col = Color(ann.colorArgb)
                                when (ann.type) {
                                    AnnotationType.HIGHLIGHT -> drawRect(col.copy(alpha = 0.35f), Offset(px, py), Size(pw, ph))
                                    AnnotationType.UNDERLINE -> drawLine(col, Offset(px, py + ph), Offset(px + pw, py + ph), strokeWidth = 3f)
                                    AnnotationType.STRIKE -> drawLine(col, Offset(px, py + ph / 2f), Offset(px + pw, py + ph / 2f), strokeWidth = 3f)
                                    AnnotationType.RECT -> drawRect(col, Offset(px, py), Size(pw, ph), style = Stroke(4f))
                                    AnnotationType.CIRCLE -> drawOval(col, Offset(px, py), Size(pw, ph), style = Stroke(4f))
                                    AnnotationType.ARROW -> drawLine(col, Offset(px, py), Offset(px + pw, py + ph), strokeWidth = 4f)
                                    AnnotationType.PEN -> {
                                        if (ann.points.size >= 2) {
                                            val path = Path().apply {
                                                ann.points.forEachIndexed { i, pt ->
                                                    if (i == 0) moveTo(pt.x * size.width, pt.y * size.height)
                                                    else lineTo(pt.x * size.width, pt.y * size.height)
                                                }
                                            }
                                            drawPath(path, col, style = Stroke(4f, cap = StrokeCap.Round, join = StrokeJoin.Round))
                                        }
                                    }
                                    AnnotationType.NOTE -> {
                                        drawRect(Color(0xFFFEF08A), Offset(px, py), Size(pw.coerceAtLeast(110f), ph.coerceAtLeast(48f)))
                                        drawRect(Color(0xFFEAB308), Offset(px, py), Size(pw.coerceAtLeast(110f), ph.coerceAtLeast(48f)), style = Stroke(2f))
                                    }
                                    AnnotationType.TEXT, AnnotationType.SIGNATURE -> {
                                        drawRect(col.copy(alpha = 0.15f), Offset(px, py), Size(pw.coerceAtLeast(80f), ph.coerceAtLeast(28f)))
                                        drawRect(col, Offset(px, py), Size(pw.coerceAtLeast(80f), ph.coerceAtLeast(28f)), style = Stroke(1.5f))
                                    }
                                }
                            }

                            // Active pen preview
                            if (activePenPoints.size >= 2) {
                                val path = Path().apply {
                                    activePenPoints.forEachIndexed { i, pt ->
                                        if (i == 0) moveTo(pt.x * size.width, pt.y * size.height)
                                        else lineTo(pt.x * size.width, pt.y * size.height)
                                    }
                                }
                                drawPath(path, activeColor, style = Stroke(4f, cap = StrokeCap.Round))
                            }

                            val ds = dragStart
                            val de = dragEnd
                            if (ds != null && de != null) {
                                val tl = Offset(minOf(ds.x, de.x), minOf(ds.y, de.y))
                                val sz = Size(abs(de.x - ds.x), abs(de.y - ds.y))
                                drawRect(activeColor.copy(alpha = 0.25f), tl, sz)
                            }
                        }
                    }
                }
            }
        }
    }

    pendingTextOffset?.let { offset ->
        AlertDialog(
            onDismissRequest = { pendingTextOffset = null },
            title = { Text(if (activeTool == AnnotationType.NOTE) "Add Note / إضافة ملاحظة" else "Add Text / إضافة نص") },
            text = {
                OutlinedTextField(
                    value = textInput,
                    onValueChange = { textInput = it },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (textInput.isNotBlank()) {
                        onAddAnnotation(
                            PdfAnnotation(
                                id = "ann-${System.currentTimeMillis()}",
                                pageNumber = currentPage,
                                type = activeTool,
                                x = offset.x,
                                y = offset.y,
                                width = 0.36f,
                                height = 0.08f,
                                colorArgb = activeColor.toArgb(),
                                text = textInput,
                                fontSize = textSize,
                                bold = isBold,
                                italic = isItalic,
                                underline = isUnderline
                            )
                        )
                    }
                    pendingTextOffset = null
                }) { Text(strings.apply) }
            },
            dismissButton = {
                TextButton(onClick = { pendingTextOffset = null }) { Text(strings.cancel) }
            }
        )
    }

    if (showSignatureModal) {
        SignaturePadDialog(
            strings = strings,
            onDismiss = { showSignatureModal = false },
            onConfirm = { bmp ->
                val sigPath = onSaveSignatureBitmap(bmp)
                onAddAnnotation(
                    PdfAnnotation(
                        id = "sig-${System.currentTimeMillis()}",
                        pageNumber = currentPage,
                        type = AnnotationType.SIGNATURE,
                        x = 0.55f,
                        y = 0.78f,
                        width = 0.34f,
                        height = 0.12f,
                        colorArgb = activeColor.toArgb(),
                        bitmapPath = sigPath
                    )
                )
                showSignatureModal = false
            }
        )
    }
}

@Composable
private fun SignaturePadDialog(
    strings: AppStrings,
    onDismiss: () -> Unit,
    onConfirm: (Bitmap) -> Unit
) {
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    val currentStroke = remember { mutableStateListOf<Offset>() }
    var canvasW by remember { mutableFloatStateOf(600f) }
    var canvasH by remember { mutableFloatStateOf(240f) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(strings.addSignature, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(180.dp)
                        .border(1.dp, Color.Gray, RoundedCornerShape(12.dp))
                ) {
                    Canvas(
                        modifier = Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectDragGestures(
                                    onDragStart = { pos ->
                                        canvasW = size.width.toFloat().coerceAtLeast(1f)
                                        canvasH = size.height.toFloat().coerceAtLeast(1f)
                                        currentStroke.clear()
                                        currentStroke.add(pos)
                                    },
                                    onDrag = { change, _ ->
                                        change.consume()
                                        currentStroke.add(change.position)
                                    },
                                    onDragEnd = {
                                        if (currentStroke.size >= 2) strokes.add(currentStroke.toList())
                                        currentStroke.clear()
                                    }
                                )
                            }
                    ) {
                        canvasW = size.width.coerceAtLeast(1f)
                        canvasH = size.height.coerceAtLeast(1f)
                        strokes.forEach { st ->
                            val path = Path().apply {
                                st.forEachIndexed { idx, p ->
                                    if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
                                }
                            }
                            drawPath(path, Color(0xFF0F172A), style = Stroke(5f, cap = StrokeCap.Round, join = StrokeJoin.Round))
                        }
                        if (currentStroke.size >= 2) {
                            val path = Path().apply {
                                currentStroke.forEachIndexed { idx, p ->
                                    if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
                                }
                            }
                            drawPath(path, Color(0xFF0F172A), style = Stroke(5f, cap = StrokeCap.Round, join = StrokeJoin.Round))
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val bmp = Bitmap.createBitmap(600, 240, Bitmap.Config.ARGB_8888)
                val c = AndroidCanvas(bmp)
                val paint = AndroidPaint(AndroidPaint.ANTI_ALIAS_FLAG).apply {
                    color = android.graphics.Color.parseColor("#0F172A")
                    style = AndroidPaint.Style.STROKE
                    strokeWidth = 7f
                    strokeCap = AndroidPaint.Cap.ROUND
                    strokeJoin = AndroidPaint.Join.ROUND
                }
                strokes.forEach { st ->
                    val ap = AndroidPath()
                    st.forEachIndexed { idx, pt ->
                        val sx = (pt.x / canvasW).coerceIn(0f, 1f) * 600f
                        val sy = (pt.y / canvasH).coerceIn(0f, 1f) * 240f
                        if (idx == 0) ap.moveTo(sx, sy) else ap.lineTo(sx, sy)
                    }
                    c.drawPath(ap, paint)
                }
                onConfirm(bmp)
            }) {
                Icon(Icons.Filled.Check, contentDescription = null)
                Spacer(Modifier.width(4.dp))
                Text(strings.apply)
            }
        },
        dismissButton = {
            Row {
                TextButton(onClick = { strokes.clear() }) { Text(strings.clear) }
                TextButton(onClick = onDismiss) { Text(strings.cancel) }
            }
        }
    )
}
