"""
ResearchGPT — ML Service Entry Point
FastAPI app with health checks, pipeline endpoint, WebSocket streaming, and embedding proxy.
"""

import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from schemas import PipelineRequest, PipelineResponse
from pipeline import ResearchPipeline
from nomic_embed import embed, embed_batch, health_check as embed_health
from pydantic import BaseModel

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)
logger = logging.getLogger("researchgpt.main")


# ── Lifespan ─────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("ResearchGPT ML Service starting up")
    embed_status = await embed_health()
    if embed_status["ollama_reachable"]:
        logger.info("Ollama connected — Nomic model loaded: %s", embed_status["nomic_model_loaded"])
    else:
        logger.warning("Ollama not reachable — embedding will fail until Ollama is started")
    yield
    logger.info("ResearchGPT ML Service shutting down")


# ── App ──────────────────────────────────────────────────────────

app = FastAPI(
    title="ResearchGPT ML Service",
    version="2.0.0",
    description="AI agent pipeline for autonomous research",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Health ───────────────────────────────────────────────────────

@app.get("/health")
async def health():
    embed_status = await embed_health()
    return {
        "status": "healthy",
        "service": "ml_service",
        "version": "2.0.0",
        "ollama": embed_status,
    }


# ── Embedding proxy ─────────────────────────────────────────────

class EmbedRequest(BaseModel):
    text: str


class EmbedBatchRequest(BaseModel):
    texts: list[str]


@app.post("/embed")
async def embed_text(req: EmbedRequest):
    try:
        vector = await embed(req.text)
        return {"embedding": vector, "dimensions": len(vector)}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Embedding failed: {e}")


@app.post("/embed/batch")
async def embed_texts(req: EmbedBatchRequest):
    if len(req.texts) > 100:
        raise HTTPException(status_code=400, detail="Max 100 texts per batch")
    try:
        vectors = await embed_batch(req.texts)
        return {"embeddings": vectors, "count": len(vectors), "dimensions": 768}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Batch embedding failed: {e}")


# ── Pipeline (HTTP) ─────────────────────────────────────────────

@app.post("/pipeline/run", response_model=PipelineResponse)
async def run_pipeline(req: PipelineRequest):
    """
    Run the full research pipeline (HTTP request-response).
    Returns complete results after all agents finish.
    """
    logger.info(
        "Pipeline request: session=%s, query='%s', depth=%s",
        req.session_id, req.query[:80], req.depth,
    )
    pipeline = ResearchPipeline(request=req)
    result = await pipeline.run()
    return result


# ── Pipeline (WebSocket Streaming) ──────────────────────────────

@app.websocket("/pipeline/stream")
async def stream_pipeline(ws: WebSocket):
    """
    WebSocket endpoint for real-time pipeline streaming.
    Client sends a PipelineRequest JSON, then receives
    PipelineResponse updates as each agent step progresses.
    """
    await ws.accept()
    logger.info("WebSocket client connected for pipeline streaming")

    try:
        # Receive the pipeline request
        raw = await ws.receive_text()
        req = PipelineRequest.model_validate_json(raw)

        logger.info(
            "WS Pipeline: session=%s, query='%s', depth=%s",
            req.session_id, req.query[:80], req.depth,
        )

        # Status callback — sends JSON to the WebSocket client
        async def on_status(response: PipelineResponse):
            try:
                await ws.send_text(response.model_dump_json())
            except Exception as e:
                logger.warning("WS send failed: %s", e)

        # Run pipeline with streaming callback
        pipeline = ResearchPipeline(request=req, on_status_update=on_status)
        result = await pipeline.run()

        # Send final result
        await ws.send_text(result.model_dump_json())
        logger.info("WS Pipeline complete: session=%s, status=%s", req.session_id, result.status.value)

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error("WebSocket pipeline error: %s", e)
        try:
            await ws.send_text(json.dumps({"error": str(e)}))
        except Exception:
            pass
    finally:
        try:
            await ws.close()
        except Exception:
            pass
