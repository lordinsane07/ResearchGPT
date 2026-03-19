/**
 * ResearchGPT — BullMQ Research Worker
 * Processes research pipeline jobs asynchronously.
 * Phase 1: skeleton with ML service call.
 * Phase 2: full agent pipeline wiring.
 */

import { Worker, Job } from "bullmq";
import axios from "axios";
import { ResearchSession } from "../db/mongo.js";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

interface ResearchJobData {
  sessionId: string;
  userId: string;
  query: string;
  depth: string;
}

export function startResearchWorker(): Worker {
  // Redis is in mock mode — use a dummy connection config.
  // This worker is not currently used (pipeline runs via runResearchBackground),
  // but we keep it compilable for future BullMQ integration.
  const connection = { host: "127.0.0.1", port: 6379 };

  const worker = new Worker<ResearchJobData>(
    "research",
    async (job: Job<ResearchJobData>) => {
      const { sessionId, userId, query, depth } = job.data;
      console.log(`[Worker] Processing research job: session=${sessionId}`);

      try {
        // Update session to running
        await ResearchSession.findByIdAndUpdate(sessionId, {
          status: "running",
        });

        // Call ML service pipeline
        const response = await axios.post(
          `${ML_SERVICE_URL}/pipeline/run`,
          {
            session_id: sessionId,
            user_id: userId,
            query,
            depth,
          },
          { timeout: 120000 } // 2 min timeout
        );

        const result = response.data;

        // Update session with results
        await ResearchSession.findByIdAndUpdate(sessionId, {
          status: result.status === "complete" ? "complete" : "failed",
          researchPlan: result.research_plan || null,
          findings: result.findings || [],
          insights: result.insights || null,
          outputs: result.outputs || {},
          durationMs: result.duration_ms || null,
        });

        console.log(`[Worker] Research complete: session=${sessionId}`);
      } catch (err) {
        console.error(`[Worker] Research failed: session=${sessionId}`, err);
        await ResearchSession.findByIdAndUpdate(sessionId, {
          status: "failed",
        });
        throw err;
      }
    },
    {
      connection: connection as any,
      concurrency: 3,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 50 },
    }
  );

  worker.on("completed", (job) => {
    console.log(`[Worker] Job ${job.id} completed`);
  });

  worker.on("failed", (job: Job<ResearchJobData> | undefined, err: Error) => {
    console.error(`[Worker] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
