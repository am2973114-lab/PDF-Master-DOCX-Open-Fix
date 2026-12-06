package com.pdfmaster.app

import com.pdfmaster.app.engine.excel.TableExtractor
import com.pdfmaster.app.model.CellValueType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TableExtractorTest {

    @Test
    fun classifyNumbersCurrenciesAndPercentages() {
        val pct = TableExtractor.classifyCell("15.5%")
        assertEquals(CellValueType.PERCENTAGE, pct.type)
        assertEquals(0.155, pct.numericValue ?: 0.0, 0.0001)

        val curr = TableExtractor.classifyCell("1,250.00 ر.س")
        assertEquals(CellValueType.CURRENCY, curr.type)
        assertEquals(1250.0, curr.numericValue ?: 0.0, 0.01)

        val num = TableExtractor.classifyCell("42")
        assertEquals(CellValueType.NUMBER, num.type)
        assertEquals(42.0, num.numericValue ?: 0.0, 0.001)
    }

    @Test
    fun extractArabicTableFromPipeLines() {
        val lines = listOf(
            "رقم | المنتج | الكمية | السعر",
            "1 | طابعة | 2 | 1500 ر.س",
            "2 | ورق | 10 | 25 ر.س"
        )
        val sheets = TableExtractor.extractTablesFromLines(lines, 1)
        assertEquals(1, sheets.size)
        assertTrue(sheets[0].rtl)
        assertEquals(4, sheets[0].headers.size)
        assertEquals(2, sheets[0].rows.size)
    }

    @Test
    fun ordinaryArabicBookParagraphsAreNotConvertedIntoTables() {
        val lines = listOf(
            "وهي تمشي في المدينة ابتعدت عن حدود حياتها، عن حدود ما كانت تعرفه منها.",
            "كثيراً ما أسامح الناس لأنها ابتعدت، فمشت وقطعت مسافة خارج مدينة الأنوار.",
            "وجدت نفسها وحيدة الآن، والمكان خالٍ هنا، والمدينة بعيدة هناك."
        )

        val sheets = TableExtractor.extractTablesFromLines(lines, 2)
        assertTrue("Book paragraphs must not become invented spreadsheet rows", sheets.isEmpty())
    }

    @Test
    fun parsePageRanges() {
        assertEquals(listOf(1, 2, 3, 5), TableExtractor.parsePageRange("1-3, 5", 8))
        assertEquals(listOf(1, 2, 3), TableExtractor.parsePageRange("", 3))
    }
}
