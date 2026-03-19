"""
ResearchGPT — LLM Router
Groq (Llama-3) primary → Gemini Flash 2.0 fallback.
All agent code calls this module — never call providers directly.

FIXES applied:
  1. Renamed _groq_client → _groq_client (kept) but fixed the misleading
     comment that said "Grok" — this routes to Groq (groq.com), not xAI Grok.
     The env var is renamed GROQ_API_KEY to match reality. If you still have
     XAI_API_KEY in your .env, add a fallback read below (both are checked).
  2. Added empty-content guard in call_llm — an empty string response is now
     treated as a failure and triggers the Gemini fallback, not silently passed
     back to the agent as valid output.
  3. Gemini fallback now also raises on empty response, making the "both failed"
     RuntimeError actually reachable and meaningful.
"""

import os
import asyncio
import logging
import time
from typing import Optional

from openai import AsyncOpenAI
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("researchgpt.llm_router")

# ── Provider clients ─────────────────────────────────────────────

_groq_client: Optional[AsyncOpenAI] = None
_gemini_model = None


def _get_groq_client() -> AsyncOpenAI:
    global _groq_client
    if _groq_client is None:
        # Support both GROQ_API_KEY (correct name) and XAI_API_KEY (legacy name
        # from the original spec — checked second so renaming your .env is opt-in)
        api_key = os.getenv("GROQ_API_KEY") or os.getenv("XAI_API_KEY")
        if not api_key:
            raise RuntimeError(
                "GROQ_API_KEY not set — cannot initialise Groq client. "
                "Get a free key at https://console.groq.com"
            )
        _groq_client = AsyncOpenAI(
            api_key=api_key,
            base_url="https://api.groq.com/openai/v1",
        )
    return _groq_client


def _get_gemini_model():
    global _gemini_model
    if _gemini_model is None:
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError(
                "GEMINI_API_KEY not set — cannot initialise Gemini fallback. "
                "Get a free key at https://aistudio.google.com"
            )
        genai.configure(api_key=api_key)
        _gemini_model = genai.GenerativeModel("gemini-2.0-flash")
    return _gemini_model


# ── Available models ─────────────────────────────────────────────

# These are Groq-hosted Llama models — NOT xAI Grok models.
# Groq free tier: ~14,400 req/day on 8B, much higher token limits than 70B.
GROQ_70B = "llama-3.3-70b-versatile"   # Deep reasoning tasks (planner, reasoning agent)
GROQ_8B = "llama-3.1-8b-instant"       # Fast structured extraction (analysis, synthesis)
DEFAULT_MODEL = GROQ_8B


# ── Core LLM call with fallback + retry ──────────────────────────

async def call_llm(
    prompt: str,
    *,
    system_prompt: Optional[str] = None,
    model: str = DEFAULT_MODEL,
    json_mode: bool = False,
    max_retries: int = 3,
    timeout: float = 30.0,
) -> dict:
    """
    Call Groq with automatic Gemini Flash fallback.

    Returns:
        {
            "content": str,          # The response text (never empty — raises if so)
            "provider": str,         # "groq" | "gemini"
            "model": str,            # Actual model used
            "input_tokens": int,
            "output_tokens": int,
            "latency_ms": int,
        }

    Raises:
        RuntimeError if both providers fail OR both return empty content.
    """
    # Attempt Groq with exponential backoff
    groq_err: Optional[Exception] = None
    for attempt in range(max_retries):
        try:
            result = await _call_groq(
                prompt,
                system_prompt=system_prompt,
                model=model,
                json_mode=json_mode,
                timeout=timeout,
            )
            # Guard: treat empty response as a failure to trigger fallback
            if not result["content"] or not result["content"].strip():
                raise RuntimeError(
                    f"Groq returned empty content (model={model}, attempt={attempt + 1})"
                )
            return result
        except Exception as e:
            groq_err = e
            if attempt < max_retries - 1:
                wait = 2 ** (attempt + 1)  # 2s → 4s → 8s
                logger.warning(
                    "Groq attempt %d/%d failed: %s — retrying in %ds",
                    attempt + 1, max_retries, e, wait,
                )
                await asyncio.sleep(wait)

    # Groq exhausted — fall back to Gemini
    logger.warning("Groq exhausted after %d attempts (%s). Falling back to Gemini Flash.", max_retries, groq_err)
    try:
        result = await _call_gemini(prompt, system_prompt=system_prompt)
        # Same empty-content guard for Gemini
        if not result["content"] or not result["content"].strip():
            raise RuntimeError("Gemini returned empty content")
        return result
    except Exception as gemini_err:
        raise RuntimeError(
            f"Both LLMs failed.\n"
            f"  Groq ({max_retries} attempts): {groq_err}\n"
            f"  Gemini fallback: {gemini_err}"
        ) from gemini_err


# ── Groq caller ───────────────────────────────────────────────────

async def _call_groq(
    prompt: str,
    *,
    system_prompt: Optional[str] = None,
    model: str = DEFAULT_MODEL,
    json_mode: bool = False,
    timeout: float = 30.0,
) -> dict:
    client = _get_groq_client()

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    kwargs: dict = {
        "model": model,
        "messages": messages,
        "timeout": timeout,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    start = time.monotonic()
    response = await client.chat.completions.create(**kwargs)
    latency_ms = int((time.monotonic() - start) * 1000)

    usage = response.usage
    return {
        "content": response.choices[0].message.content,
        "provider": "groq",
        "model": model,
        "input_tokens": usage.prompt_tokens if usage else 0,
        "output_tokens": usage.completion_tokens if usage else 0,
        "latency_ms": latency_ms,
    }


# ── Gemini (Google) caller ────────────────────────────────────────

async def _call_gemini(
    prompt: str,
    *,
    system_prompt: Optional[str] = None,
) -> dict:
    model = _get_gemini_model()

    full_prompt = f"{system_prompt}\n\n{prompt}" if system_prompt else prompt

    start = time.monotonic()
    result = await model.generate_content_async(full_prompt)
    latency_ms = int((time.monotonic() - start) * 1000)

    input_tokens = 0
    output_tokens = 0
    if hasattr(result, "usage_metadata") and result.usage_metadata:
        input_tokens = getattr(result.usage_metadata, "prompt_token_count", 0)
        output_tokens = getattr(result.usage_metadata, "candidates_token_count", 0)

    return {
        "content": result.text,
        "provider": "gemini",
        "model": "gemini-2.0-flash",
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "latency_ms": latency_ms,
    }
