/**
 * ResearchGPT — Document Routes
 * POST /upload   — PDF upload → extract → chunk → embed → store
 * GET  /search   — semantic vector search over user's documents
 */

import { Router, Request, Response } from "express";
import multer from "multer";
import axios from "axios";
import { DocumentModel } from "../db/mongo.js";
import { authMiddleware } from "../middleware/auth.js";

const router = Router();
const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

// Multer config: 20MB max, PDF only
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are accepted"));
    }
  },
});

router.use(authMiddleware);

// ── PDF Upload ──────────────────────────────────────────────────

router.post(
  "/upload",
  upload.single("file"),   // ← FIXED: was upload.array("files", 10)
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;  // ← FIXED: was req.files (array)

      if (!file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }

      try {
        const pdfParse = (await import("pdf-parse")).default;
        const parsed = await pdfParse(file.buffer);
        const text = parsed.text;

        if (!text || text.trim().length === 0) {
          res.status(400).json({ error: "No text content extracted from PDF" });
          return;
        }

        const chunks = chunkText(text, 1000, 200);

        let embedding: number[] = [];
        try {
          const embedResp = await axios.post(`${ML_SERVICE_URL}/embed`, {
            text: text.substring(0, 2000),
          });
          embedding = embedResp.data.embedding;
        } catch (embedErr) {
          console.warn("[Documents] Embedding failed, storing without vector:", embedErr);
        }

        const title =
          parsed.info?.Title ||
          file.originalname.replace(".pdf", "") ||
          text.split("\n")[0]?.substring(0, 100);

        const doc = await DocumentModel.create({
          title,
          authors: parsed.info?.Author ? [parsed.info.Author] : [],
          year: extractYear(parsed.info?.CreationDate || text),
          source: "upload",
          content: text,
          chunks,
          embedding,
          metadata: {
            pages: parsed.numpages,
            originalFilename: file.originalname,
            fileSize: file.size,
          },
          uploadedBy: req.user!.userId,
        });

        res.status(201).json({
          documentId: doc._id,   // ← matches what DocumentUpload.tsx reads
          title,
          chunks: chunks.length,
        });

      } catch (fileErr) {
        console.error(`[Documents] Failed to process ${file.originalname}:`, fileErr);
        res.status(500).json({ error: "Processing failed" });
      }

    } catch (err: unknown) {
      // Surface Multer errors cleanly
      if (err instanceof multer.MulterError) {
        res.status(400).json({ error: err.message });
        return;
      }
      console.error("[Documents] Upload error:", err);
      res.status(500).json({ error: "Upload failed" });
    }
  }
);

// ── Semantic Search ─────────────────────────────────────────────

router.get("/search", async (req: Request, res: Response): Promise<void> => {
  try {
    const query = req.query.q as string;
    if (!query || query.trim().length === 0) {
      res.status(400).json({ error: "Query parameter 'q' is required" });
      return;
    }

    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit as string) || 10));

    let queryEmbedding: number[];
    try {
      const embedResp = await axios.post(`${ML_SERVICE_URL}/embed`, { text: query });
      queryEmbedding = embedResp.data.embedding;
    } catch {
      console.warn("[Documents] Embedding failed, falling back to text search");
      const docs = await DocumentModel.find(
        { uploadedBy: req.user!.userId, $text: { $search: query } },
        { score: { $meta: "textScore" } }
      )
        .sort({ score: { $meta: "textScore" } })
        .limit(limit)
        .lean();

      res.json({ results: docs, searchType: "text" });
      return;
    }

    const results = await DocumentModel.aggregate([
      {
        $vectorSearch: {
          index: "document_embeddings",
          path: "embedding",
          queryVector: queryEmbedding,
          numCandidates: limit * 10,
          limit,
          filter: { uploadedBy: req.user!.userId },
        },
      },
      {
        $project: {
          title: 1, authors: 1, year: 1, source: 1,
          metadata: 1, createdAt: 1,
          score: { $meta: "vectorSearchScore" },
          snippet: { $substrBytes: ["$content", 0, 300] },
        },
      },
    ]);

    res.json({ results, searchType: "vector" });
  } catch (err) {
    console.error("[Documents] Search error:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

// ── Helpers ─────────────────────────────────────────────────────

function chunkText(text: string, chunkSize = 1000, overlap = 200): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const chunk = text.slice(start, start + chunkSize).trim();
    if (chunk.length > 0) chunks.push(chunk);
    start += chunkSize - overlap;
  }
  return chunks;
}

function extractYear(text: string): number | null {
  const match = text.match(/\b(20[0-2]\d)\b/);
  return match ? parseInt(match[1], 10) : null;
}

export default router;