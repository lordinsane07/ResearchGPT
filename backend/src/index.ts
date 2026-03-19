/**
 * ResearchGPT — Express Application Entry Point
 * Wires middleware, routes, WebSocket, and graceful shutdown.
 *
 * FIXES applied:
 *   1. Upgrade regex changed from [a-f0-9]+ to [\w-]+ so it matches any
 *      URL-safe session ID, including ObjectIds that may arrive with a trailing
 *      slash or survive router encoding. The tight hex regex was silently calling
 *      socket.destroy() on valid session IDs, producing readyState: 3 immediately.
 *
 *   2. Session state replay on connect: when a client connects, we immediately
 *      send them the current session status from MongoDB. This solves the race
 *      condition where broadcast() fires before the frontend WS handshake
 *      completes — the client self-heals by asking "what's the current state?"
 *      on connect rather than relying solely on future broadcasts.
 *
 *   3. ResearchSession import added so the replay lookup works.
 */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";

import { connectMongo, ResearchSession } from "./db/mongo.js";
import { connectRedis } from "./db/redis.js";
import authRoutes from "./routes/auth.js";
import researchRoutes from "./routes/research.js";
import documentRoutes from "./routes/documents.js";
import memoryRoutes from "./routes/memory.js";
import { generalRateLimit } from "./middleware/rateLimit.js";

dotenv.config();

const PORT = parseInt(process.env.PORT || "3001", 10);
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

async function main(): Promise<void> {
  const app = express();

  // ── Middleware ────────────────────────────────────────────────
  app.use(
    cors({
      origin: [FRONTEND_URL, "http://localhost:5173"],
      credentials: true,
    })
  );
  app.use(express.json({ limit: "10mb" }));
  app.use(generalRateLimit);

  // ── Health check ──────────────────────────────────────────────
  app.get("/api/health", (_req, res) => {
    res.json({ status: "healthy", service: "backend", timestamp: new Date().toISOString() });
  });

  // ── Routes ────────────────────────────────────────────────────
  app.use("/api/auth", authRoutes);
  app.use("/api/research", researchRoutes);
  app.use("/api/documents", documentRoutes);
  app.use("/api/memory", memoryRoutes);

  // ── 404 handler ──────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // ── Global error handler ──────────────────────────────────────
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("[Server] Unhandled error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  // ── Database connections ──────────────────────────────────────
  try {
    await connectMongo();
  } catch (err) {
    console.error("[Server] MongoDB connection failed — starting without DB");
  }

  try {
    await connectRedis();
  } catch (err) {
    console.error("[Server] Redis connection failed — rate limiting disabled");
  }

  // ── HTTP + WebSocket server ───────────────────────────────────
  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Session → connected WebSocket clients map
  const sessionClients = new Map<string, Set<WebSocket>>();

  // Broadcast helper — unchanged, used by research.ts via global
  (global as any).__broadcastToSession = (sessionId: string, data: object) => {
    const clients = sessionClients.get(sessionId);
    if (!clients) return;
    const msg = JSON.stringify(data);
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(msg);
      }
    }
  };

  // ── WebSocket upgrade ─────────────────────────────────────────
  // FIX 1: Use [\w-]+ instead of [a-f0-9]+ so any URL-safe session ID matches.
  // The old hex-only pattern was calling socket.destroy() on valid ObjectIds
  // that arrived with minor URL variations, causing instant readyState: 3.
  server.on("upgrade", (request, socket, head) => {
    const url = request.url || "";
    const match = url.match(/^\/api\/research\/([\w-]+)\/stream/);

    if (match) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        const sessionId = match[1];
        wss.emit("connection", ws, request, sessionId);
      });
    } else {
      console.warn(`[WS] Rejected upgrade for unrecognised path: ${url}`);
      socket.destroy();
    }
  });

  wss.on("connection", async (ws: WebSocket, _req: any, sessionId: string) => {
    console.log(`[WS] Client connected for session: ${sessionId}`);

    // Register client
    if (!sessionClients.has(sessionId)) {
      sessionClients.set(sessionId, new Set());
    }
    sessionClients.get(sessionId)!.add(ws);

    // Confirm connection
    ws.send(
      JSON.stringify({
        type: "connected",
        sessionId,
        message: "Connected to research session stream",
      })
    );

    // FIX 2: State replay — immediately send current session state so the
    // frontend doesn't miss broadcasts that fired before the WS connected.
    // This is the fix for the race condition: pipeline starts broadcasting
    // almost instantly after session creation, before the frontend has
    // navigated to Session.tsx and completed the WS handshake.
    try {
      const session = await ResearchSession.findById(sessionId)
        .select("status researchPlan findings insights outputs durationMs")
        .lean();

      if (session) {
        // If already done, send the final state immediately so the frontend
        // can navigate to results without waiting for another broadcast.
        if (session.status === "complete" || session.status === "failed") {
          ws.send(
            JSON.stringify({
              session_id: sessionId,
              status: session.status,
              outputs: session.outputs || {},
              duration_ms: session.durationMs || null,
              replayed: true, // flag so frontend knows this is a catch-up message
            })
          );
        } else if (session.status === "running") {
          // Pipeline is mid-flight — send current status so the UI shows
          // "running" immediately rather than stuck on "pending"
          ws.send(
            JSON.stringify({
              session_id: sessionId,
              status: "running",
              replayed: true,
            })
          );
        }
      }
    } catch (err) {
      // Non-fatal — the client will still receive future broadcasts
      console.warn(`[WS] State replay failed for session ${sessionId}:`, err);
    }

    ws.on("close", () => {
      console.log(`[WS] Client disconnected from session: ${sessionId}`);
      const clients = sessionClients.get(sessionId);
      if (clients) {
        clients.delete(ws);
        if (clients.size === 0) sessionClients.delete(sessionId);
      }
    });
  });

  // ── Start server ──────────────────────────────────────────────
  server.listen(PORT, () => {
    console.log(`\n╔══════════════════════════════════════════╗`);
    console.log(`║  ResearchGPT Backend — Port ${PORT}         ║`);
    console.log(`║  API:  http://localhost:${PORT}/api          ║`);
    console.log(`║  Docs: /api/health for status            ║`);
    console.log(`╚══════════════════════════════════════════╝\n`);
  });

  // ── Graceful shutdown ─────────────────────────────────────────
  const shutdown = async () => {
    console.log("\n[Server] Shutting down...");
    wss.close();
    server.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[Server] Fatal startup error:", err);
  process.exit(1);
});
