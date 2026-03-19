"""
ResearchGPT — Nomic Embed Wrapper
Local embeddings via Ollama (nomic-embed-text-v1.5, 768-dim).
Zero cost, zero API keys, zero rate limits.
"""

import os
import asyncio
import logging
from typing import Optional, Any

import httpx
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("researchgpt.nomic_embed")

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
NOMIC_MODEL = os.getenv("NOMIC_MODEL", "nomic-embed-text")
EMBED_DIMENSIONS = 768
TIMEOUT_SECONDS = 15.0


async def embed(text: str) -> list[float]:
    """
    Embed a single text string → 768-dim vector via Ollama.
    Raises httpx.ConnectError if Ollama is not running.
    """
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
        resp = await client.post(
            f"{OLLAMA_BASE_URL}/api/embeddings",
            json={"model": NOMIC_MODEL, "prompt": text},
        )
        resp.raise_for_status()
        embedding = resp.json()["embedding"]

    if len(embedding) != EMBED_DIMENSIONS:
        logger.warning(
            "Expected %d dims, got %d — model mismatch?",
            EMBED_DIMENSIONS, len(embedding),
        )

    return embedding


async def embed_batch(texts: list[str], concurrency: int = 5) -> list[list[float]]:
    """
    Embed multiple texts with bounded concurrency.
    Ollama processes one at a time internally, but we pipeline requests.
    """
    semaphore = asyncio.Semaphore(concurrency)

    async def _embed_one(text: str) -> list[float]:
        async with semaphore:
            return await embed(text)

    results = await asyncio.gather(
        *[_embed_one(t) for t in texts],
        return_exceptions=True,
    )

    # Raise first exception if any failed
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            logger.error("Embedding failed for text %d: %s", i, r)
            raise r

    return results  # type: ignore


async def health_check() -> dict[str, Any]:
    """Check if Ollama is reachable and the Nomic model is loaded."""
    result: dict[str, Any] = {
        "ollama_reachable": False,
        "nomic_model_loaded": False,
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            resp.raise_for_status()
            models = resp.json().get("models", [])
            model_names = [m.get("name", "") for m in models]
            nomic_available = any(NOMIC_MODEL in name for name in model_names)
            result["ollama_reachable"] = True
            result["nomic_model_loaded"] = nomic_available
            result["available_models"] = model_names
    except Exception as e:
        result["error"] = str(e)
        
    return result
