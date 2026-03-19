"""
ResearchGPT — Agent 3: Analysis
Parallel LLM extraction of findings from documents.
Uses grok-3-mini for speed (structured extraction, not deep reasoning).
"""

import asyncio
import json
import logging
from typing import Optional, Any, Awaitable

try:
    from llm_router import call_llm, GROQ_8B
    from schemas import RankedDocument, ExtractedFindings
except ImportError:
    from .llm_router import call_llm, GROQ_8B
    from .schemas import RankedDocument, ExtractedFindings

logger = logging.getLogger("researchgpt.agents.analysis")

SYSTEM_PROMPT = """You are a research analysis agent. Your task is to extract structured findings from a research document.

Given a document title, source, and content snippet, extract:
- key_findings: 3-8 specific factual findings or claims from the document
- methodology: Brief description of the research method used (1-2 sentences)
- limitations: 1-4 limitations or caveats noted
- citations: Key references or prior work mentioned
- themes: 2-5 high-level topic labels this document covers

IMPORTANT:
- Be specific and factual, not vague
- Quote actual claims, not summaries
- If information is not available, use empty lists/strings
- Return ONLY valid JSON matching the schema above"""

# Limit parallel LLM calls to avoid rate limiting
MAX_CONCURRENT = 5


class AnalysisAgent:
    """Extracts structured findings from documents using grok-3-mini."""

    async def run(self, documents: list[RankedDocument]) -> list[ExtractedFindings]:
        if not documents:
            logger.info("No documents to analyze")
            return []

        logger.info("Analyzing %d documents with grok-3-mini", len(documents))

        # Bounded concurrency
        semaphore = asyncio.Semaphore(MAX_CONCURRENT)

        async def analyze_with_limit(doc: RankedDocument) -> Optional[ExtractedFindings]:
            async with semaphore:
                return await self._analyze_document(doc)

        tasks = [analyze_with_limit(doc) for doc in documents]
        # Use asyncio.gather safely
        results = await asyncio.gather(*tasks, return_exceptions=True)

        findings = []
        for i, result in enumerate(results):
            if isinstance(result, BaseException):
                logger.warning(
                    "Analysis failed for doc '%s': %s",
                    documents[i].title[:50], result,
                )
                # Create empty findings for failed documents
                findings.append(ExtractedFindings(
                    document_id=documents[i].id,
                    document_title=documents[i].title,
                    key_findings=[],
                    methodology="Analysis failed",
                    limitations=["Unable to extract findings due to processing error"],
                    citations=[],
                    themes=[],
                ))
            elif result is not None:
                findings.append(result)

        logger.info("Analysis complete: %d/%d documents processed", len(findings), len(documents))
        return findings

    async def _analyze_document(self, doc: RankedDocument) -> ExtractedFindings:
        """Extract findings from a single document via LLM."""
        # Ensure authors is a list for slicing
        authors_copy = list(doc.authors) if doc.authors else []
        authors_slice = authors_copy[:3]
        prompt = f"""Document Title: {doc.title}
Source: {doc.source}
Authors: {', '.join(str(a) for a in authors_slice)}
Year: {doc.year or 'Unknown'}

Content:
{doc.snippet}

Extract structured findings from this document."""

        # The provided edit snippet for this section seems to be from a different context
        # (e.g., an embedding API call). It's not syntactically valid within the `call_llm`
        # function call or relevant to this agent's purpose.
        # We will keep the original `call_llm` structure as it is correct for this agent.
        result = await call_llm(
            prompt,
            system_prompt=SYSTEM_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=20.0,
        )

        try:
            raw = json.loads(result["content"])
        except json.JSONDecodeError as e:
            logger.warning("Analysis LLM returned invalid JSON for '%s': %s", doc.title[:40], e)
            return ExtractedFindings(
                document_id=doc.id,
                document_title=doc.title,
                key_findings=[result["content"][:200]],
                methodology="",
                limitations=[],
                citations=[],
                themes=[],
            )

        return ExtractedFindings(
            document_id=doc.id,
            document_title=doc.title,
            key_findings=raw.get("key_findings", []),
            methodology=raw.get("methodology", ""),
            limitations=raw.get("limitations", []),
            citations=raw.get("citations", []),
            themes=raw.get("themes", []),
        )
