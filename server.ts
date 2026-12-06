import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ocrConfigured: Boolean(getGeminiClient()) });
});

app.post('/api/ocr/extract-tables', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'OCR_NOT_CONFIGURED',
        message: 'خدمة OCR السحابية غير مفعلة حاليًا (مفتاح API غير مضبوط في الإعدادات).',
      });
      return;
    }

    const body = req.body as {
      pages?: Array<{ pageNumber: number; imageBase64: string; mimeType?: string }>;
      languageHint?: 'ar' | 'en' | 'auto';
    };

    if (!body?.pages || !Array.isArray(body.pages) || body.pages.length === 0) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'لم يتم إرسال صفحات صالحة للتحليل.',
      });
      return;
    }

    const pagesToProcess = body.pages.slice(0, 10);
    const languageHint = body.languageHint ?? 'auto';

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];

    for (const p of pagesToProcess) {
      const cleanBase64 = p.imageBase64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: p.mimeType || 'image/png',
          data: cleanBase64,
        },
      });
      parts.push({
        text: `Page ${p.pageNumber}`,
      });
    }

    parts.push({
      text: `You are an ultra-accurate document OCR and table extraction engine supporting Arabic (RTL), English (LTR), numbers, currencies, percentages, and dates.
Language hint: ${languageHint}.
Analyze all provided document page images carefully.
1. Detect every table present on each page. Do NOT merge unrelated tables—output each distinct table separately with a clean descriptive sheet title (max 28 chars).
2. Extract exact column headers and every row in exact logical reading order. For Arabic tables, preserve the natural logical column order (first logical column first, e.g., رقم | المنتج | الكمية | السعر | الإجمالي).
3. Preserve numbers, decimals, currency symbols (SAR, ر.س, $, €, EGP, AED, etc.), dates, and percentage values accurately without dropping digits or punctuation.
4. Also extract the full readable raw text of the pages in rawText.
5. If no structured table exists on the page but tabular/key-value lines exist, structure them cleanly into a 2-column or multi-column table. If the page is completely blank, return an empty tables array.`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tables: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Short descriptive table title' },
                  pageNumber: { type: Type.INTEGER, description: '1-based page number' },
                  rtl: { type: Type.BOOLEAN, description: 'True if primary table text is Arabic/RTL' },
                  headers: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  rows: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
                required: ['title', 'pageNumber', 'rtl', 'headers', 'rows'],
              },
            },
            rawText: { type: Type.STRING, description: 'All OCR text recognized from pages' },
          },
          required: ['tables', 'rawText'],
        },
      },
    });

    const rawJson = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawJson);
    res.json(parsed);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'OCR processing failed';
    console.error('OCR extraction error:', errMsg);
    res.status(500).json({
      error: 'OCR_FAILED',
      message: errMsg,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDF Master server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
