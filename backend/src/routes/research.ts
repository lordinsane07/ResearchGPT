/**
 * ResearchGPT — Research Routes
 * POST /query      — start research session (creates session, fires background job)
 * GET  /:sessionId — poll session status + results
 * GET  /history    — paginated past sessions
 *
 * FIXES applied:
 *   1. axios timeout increased from 120s to 300s (5 min).
 *   2. catch block always marks session "failed" in MongoDB AND broadcasts.
 *   3. Specific timeout error message for the frontend.
 *   4. fullReport field now mapped from ML service response.
 */

import { Router, Request, Response } from "express";
import axios, { AxiosError } from "axios";
import { ResearchSession } from "../db/mongo.js";
import { authMiddleware } from "../middleware/auth.js";
import { researchRateLimit } from "../middleware/rateLimit.js";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";
const ML_PIPELINE_TIMEOUT_MS = 5 * 60 * 1000;

function broadcast(sessionId: string, data: object) {
  const fn = (global as any).__broadcastToSession;
  if (typeof fn === "function") fn(sessionId, data);
}

async function runResearchBackground(
  sessionId: string,
  userId: string,
  query: string,
  depth: string
): Promise<void> {
  try {
    console.log(`[Background] Starting research: session=${sessionId}, depth=${depth}`);
    await ResearchSession.findByIdAndUpdate(sessionId, { status: "running" });

    broadcast(sessionId, {
      session_id: sessionId,
      status: "running",
      steps: [
        { agent: "planner",   status: "running" },
        { agent: "retrieval", status: "pending" },
        { agent: "analysis",  status: "pending" },
        { agent: "reasoning", status: "pending" },
        { agent: "synthesis", status: "pending" },
        { agent: "memory",    status: "pending" },
      ],
    });

    const response = await axios.post(
      `${ML_SERVICE_URL}/pipeline/run`,
      { session_id: sessionId, user_id: userId, query, depth },
      { timeout: ML_PIPELINE_TIMEOUT_MS }
    );

    const result = response.data;
    console.log(`[Background] ML service responded: status=${result.status}, session=${sessionId}`);

    const finalStatus = result.status === "complete" ? "complete" : "failed";

    const mappedOutputs = result.outputs
      ? {
          literatureReview:    result.outputs.literature_review    || "",
          researchGaps:        result.outputs.research_gaps        || [],
          comparativeAnalysis: result.outputs.comparative_analysis || null,
          citationMatrix:      result.outputs.citation_matrix      || null,
          fullReport:          result.outputs.full_report          || "",  // ← ADDED
        }
      : {};

    if (finalStatus === "complete") {
      console.log(
        `[Background] Outputs: literatureReview=${(mappedOutputs as any).literatureReview?.length ?? 0} chars, ` +
        `gaps=${(mappedOutputs as any).researchGaps?.length ?? 0}, ` +
        `fullReport=${(mappedOutputs as any).fullReport?.length ?? 0} chars`
      );
    }

    await ResearchSession.findByIdAndUpdate(sessionId, {
      status: finalStatus,
      researchPlan: result.research_plan || null,
      findings:     result.findings      || [],
      insights:     result.insights      || null,
      outputs:      mappedOutputs,
      durationMs:   result.duration_ms   || null,
    });

    broadcast(sessionId, {
      session_id: sessionId,
      status: finalStatus,
      steps: [
        { agent: "planner",   status: "complete" },
        { agent: "retrieval", status: "complete" },
        { agent: "analysis",  status: "complete" },
        { agent: "reasoning", status: "complete" },
        { agent: "synthesis", status: "complete" },
        { agent: "memory",    status: "complete" },
      ],
      outputs:     result.outputs     || {},
      duration_ms: result.duration_ms || null,
      ...(finalStatus === "failed" && result.error
        ? { error: result.error }
        : {}),
    });

    console.log(`[Background] Research ${finalStatus}: session=${sessionId}`);
  } catch (err) {
    const isTimeout =
      err instanceof AxiosError && err.code === "ECONNABORTED";

    const errorMessage = isTimeout
      ? "Research pipeline timed out. Try a narrower query or choose 'surface' depth."
      : err instanceof Error
      ? err.message
      : "Pipeline failed with an unknown error";

    console.error(
      `[Background] Research failed (${isTimeout ? "timeout" : "error"}): session=${sessionId}`,
      err
    );

    await ResearchSession.findByIdAndUpdate(sessionId, {
      status: "failed",
    }).catch((dbErr) => {
      console.error(`[Background] Failed to update session status in DB: ${dbErr}`);
    });

    broadcast(sessionId, {
      session_id: sessionId,
      status: "failed",
      error: errorMessage,
    });
  }
}

const router = Router();
router.use(authMiddleware);

// ── Start Research Query ──────────────────────────────────────────

router.post(
  "/query",
  researchRateLimit,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { query, depth = "standard" } = req.body;

      if (!query || typeof query !== "string" || query.trim().length === 0) {
        res.status(400).json({ error: "Query is required" });
        return;
      }

      if (!["surface", "standard", "deep"].includes(depth)) {
        res.status(400).json({ error: "Depth must be surface, standard, or deep" });
        return;
      }

      const session = await ResearchSession.create({
        userId: req.user!.userId,
        query:  query.trim(),
        depth,
        status: "pending",
      });

      runResearchBackground(
        session._id.toString(),
        req.user!.userId,
        query.trim(),
        depth
      ).catch((err) => {
        console.error("[Background] Unhandled escape from runResearchBackground:", err);
      });

      res.status(201).json({
        sessionId: session._id,
        status:    "pending",
        message:   "Research session created",
      });
    } catch (err) {
      console.error("[Research] Query error:", err);
      res.status(500).json({ error: "Failed to start research session" });
    }
  }
);

// ── Get Session Status ────────────────────────────────────────────

router.get("/:sessionId", async (req: Request, res: Response): Promise<void> => {
  try {
    const session = await ResearchSession.findOne({
      _id:    req.params.sessionId,
      userId: req.user!.userId,
    });

    if (!session) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    res.json({
      id:           session._id,
      query:        session.query,
      status:       session.status,
      depth:        session.depth,
      researchPlan: session.researchPlan,
      findings:     session.findings,
      insights:     session.insights,
      outputs:      session.outputs,
      durationMs:   session.durationMs,
      createdAt:    session.createdAt,
    });
  } catch (err) {
    console.error("[Research] Get session error:", err);
    res.status(500).json({ error: "Failed to retrieve session" });
  }
});

// ── Session History ───────────────────────────────────────────────

router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const page  = Math.max(1, parseInt(req.query.page  as string) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip  = (page - 1) * limit;

    const [sessions, total] = await Promise.all([
      ResearchSession.find({ userId: req.user!.userId })
        .select("query status depth durationMs createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ResearchSession.countDocuments({ userId: req.user!.userId }),
    ]);

    res.json({
      sessions,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error("[Research] History error:", err);
    res.status(500).json({ error: "Failed to retrieve history" });
  }
});

export default router;