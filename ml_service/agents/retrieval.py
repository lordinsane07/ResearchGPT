"""
ResearchGPT — Agent 2: Retrieval
3-source parallel search with Reciprocal Rank Fusion.
No LLM calls — pure search and ranking.
"""

import asyncio
import logging
import hashlib
from typing import Optional

import httpx
from nomic_embed import embed
from schemas import ResearchPlan, RankedDocument

logger = logging.getLogger("researchgpt.agents.retrieval")

# External API endpoints
ARXIV_API = "https://export.arxiv.org/api/query"
SEMANTIC_SCHOLAR_API = "https://api.semanticscholar.org/graph/v1/paper/search"

# Fusion weights
VECTOR_WEIGHT = 0.40
TEXT_WEIGHT = 0.30
EXTERNAL_WEIGHT = 0.30


class RetrievalAgent:
    """3-source retrieval with Reciprocal Rank Fusion."""

    def __init__(self, mongo_db=None):
        self.db = mongo_db  # Optional MongoDB database connection

    async def run(self, plan: ResearchPlan) -> list[RankedDocument]:
        logger.info(
            "Retrieval: %d keywords, target=%d sources",
            len(plan.search_strategy.keywords),
            plan.estimated_sources,
        )

        query_text = " ".join(plan.search_strategy.keywords[:10])

        # Run all 3 sources in parallel
        results = await asyncio.gather(
            self._vector_search(query_text),
            self._text_search(query_text),
            self._external_search(query_text, plan.estimated_sources),
            return_exceptions=True,
        )

        vector_docs = results[0] if isinstance(results[0], list) else []
        text_docs = results[1] if isinstance(results[1], list) else []
        external_docs = results[2] if isinstance(results[2], list) else []

        if isinstance(results[0], BaseException):
            logger.warning("Vector search failed: %s", results[0])
        if isinstance(results[1], BaseException):
            logger.warning("Text search failed: %s", results[1])
        if isinstance(results[2], BaseException):
            logger.warning("External search failed: %s", results[2])

        # Reciprocal Rank Fusion
        fused = self._reciprocal_rank_fusion(
            [(vector_docs, VECTOR_WEIGHT),
             (text_docs, TEXT_WEIGHT),
             (external_docs, EXTERNAL_WEIGHT)],
        )

        # Dedup by title similarity
        deduped = self._dedup(fused)

        # Return top N
        top_n = plan.estimated_sources
        final = deduped[:top_n]

        logger.info(
            "Retrieval complete: %d vector, %d text, %d external → %d fused → %d final",
            len(vector_docs), len(text_docs), len(external_docs),
            len(fused), len(final),
        )
        return final

    # ── Source 1: MongoDB Vector Search ───────────────────────────

    async def _vector_search(self, query_text: str) -> list[RankedDocument]:
        """Embed query → cosine search via MongoDB Atlas Vector Search."""
        if self.db is None:
            logger.info("No MongoDB connection — skipping vector search")
            return []

        try:
            query_embedding = await embed(query_text)
        except Exception as e:
            logger.warning("Embedding failed, skipping vector search: %s", e)
            return []

        try:
            collection = self.db["documents"]
            pipeline = [
                {
                    "$vectorSearch": {
                        "index": "vector_index",
                        "path": "embedding",
                        "queryVector": query_embedding,
                        "numCandidates": 50,
                        "limit": 20,
                    }
                },
                {
                    "$project": {
                        "title": 1,
                        "authors": 1,
                        "year": 1,
                        "source": 1,
                        "content": {"$substr": ["$content", 0, 500]},
                        "score": {"$meta": "vectorSearchScore"},
                    }
                },
            ]
            cursor = collection.aggregate(pipeline)
            docs = []
            async for doc in cursor:
                docs.append(RankedDocument(
                    id=str(doc["_id"]),
                    title=doc.get("title", "Untitled"),
                    authors=doc.get("authors", []),
                    year=doc.get("year"),
                    source="mongodb",
                    relevance_score=doc.get("score", 0),
                    snippet=doc.get("content", "")[:300],
                    citation_key=_make_citation_key(doc.get("authors", []), doc.get("year")),
                ))
            return docs
        except Exception as e:
            logger.warning("Vector search aggregation failed: %s", e)
            return []

    # ── Source 2: MongoDB Text Search ────────────────────────────

    async def _text_search(self, query_text: str) -> list[RankedDocument]:
        """Full-text / BM25 search on document content."""
        if self.db is None:
            return []

        try:
            collection = self.db["documents"]
            cursor = collection.find(
                {"$text": {"$search": query_text}},
                {"score": {"$meta": "textScore"}, "title": 1, "authors": 1, "year": 1, "content": 1},
            ).sort([("score", {"$meta": "textScore"})]).limit(20)

            docs = []
            async for doc in cursor:
                docs.append(RankedDocument(
                    id=str(doc["_id"]),
                    title=doc.get("title", "Untitled"),
                    authors=doc.get("authors", []),
                    year=doc.get("year"),
                    source="mongodb_text",
                    relevance_score=doc.get("score", 0),
                    snippet=(doc.get("content", "")[:300]),
                    citation_key=_make_citation_key(doc.get("authors", []), doc.get("year")),
                ))
            return docs
        except Exception as e:
            logger.warning("Text search failed: %s", e)
            return []

    # ── Source 3: External APIs (arXiv + Semantic Scholar) ────────

    async def _external_search(self, query_text: str, max_results: int = 15) -> list[RankedDocument]:
        """Search arXiv and Semantic Scholar in parallel."""
        results = await asyncio.gather(
            self._search_arxiv(query_text, max_results // 2),
            self._search_semantic_scholar(query_text, max_results // 2),
            return_exceptions=True,
        )

        docs = []
        for r in results:
            if isinstance(r, list):
                docs.extend(r)
            elif isinstance(r, Exception):
                logger.warning("External search source failed: %s", r)
        return docs

    async def _search_arxiv(self, query: str, max_results: int = 8) -> list[RankedDocument]:
        """Query arXiv API for papers."""
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get(ARXIV_API, params={
                    "search_query": f"all:{query}",
                    "start": 0,
                    "max_results": max_results,
                    "sortBy": "relevance",
                    "sortOrder": "descending",
                })
                resp.raise_for_status()

            # Parse Atom XML
            import xml.etree.ElementTree as ET
            root = ET.fromstring(resp.text)
            ns = {"atom": "http://www.w3.org/2005/Atom"}

            docs = []
            for i, entry in enumerate(root.findall("atom:entry", ns)):
                title = entry.findtext("atom:title", "", ns).strip().replace("\n", " ")
                summary = entry.findtext("atom:summary", "", ns).strip()[:300]
                authors = [a.findtext("atom:name", "", ns) for a in entry.findall("atom:author", ns)]
                published = entry.findtext("atom:published", "", ns)[:4]  # year
                arxiv_id = entry.findtext("atom:id", "", ns).split("/abs/")[-1]

                docs.append(RankedDocument(
                    id=f"arxiv:{arxiv_id}",
                    title=title,
                    authors=authors[:5],
                    year=int(published) if published.isdigit() else None,
                    source="arxiv",
                    relevance_score=1.0 - (i * 0.05),  # Rank-based score
                    snippet=summary,
                    citation_key=_make_citation_key(list(authors), int(published) if published.isdigit() else None),
                ))
            return docs
        except Exception as e:
            logger.warning("arXiv search failed: %s", e)
            return []

    async def _search_semantic_scholar(self, query: str, max_results: int = 8) -> list[RankedDocument]:
        """Query Semantic Scholar API for papers."""
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get(SEMANTIC_SCHOLAR_API, params={
                    "query": query,
                    "limit": max_results,
                    "fields": "title,authors,year,abstract,citationCount",
                })
                resp.raise_for_status()

            data = resp.json()
            docs = []
            for i, paper in enumerate(data.get("data", [])):
                authors = [a.get("name", "") for a in paper.get("authors", [])]
                docs.append(RankedDocument(
                    id=f"s2:{paper.get('paperId', '')}",
                    title=paper.get("title", "Untitled"),
                    authors=authors[:5],
                    year=paper.get("year"),
                    source="semantic_scholar",
                    relevance_score=1.0 - (i * 0.05),
                    snippet=(paper.get("abstract", "") or "")[:300],
                    citation_key=_make_citation_key(list(authors), paper.get("year")),
                ))
            return docs
        except Exception as e:
            logger.warning("Semantic Scholar search failed: %s", e)
            return []

    # ── Reciprocal Rank Fusion ──────────────────────────────────

    def _reciprocal_rank_fusion(
        self,
        ranked_lists: list[tuple[list[RankedDocument], float]],
        k: int = 60,
    ) -> list[RankedDocument]:
        """
        Fuse multiple ranked lists using Reciprocal Rank Fusion.
        RRF score = Σ weight / (k + rank) for each list the doc appears in.
        """
        scores: dict[str, float] = {}
        doc_map: dict[str, RankedDocument] = {}

        for docs, weight in ranked_lists:
            for rank, doc in enumerate(docs):
                key = doc.id
                rrf_score = weight / (k + rank + 1)
                scores[key] = scores.get(key, 0) + rrf_score
                if key not in doc_map:
                    doc_map[key] = doc

        # Sort by fused score
        sorted_ids = sorted(scores, key=lambda x: scores[x], reverse=True)
        result = []
        for doc_id in sorted_ids:
            doc = doc_map[doc_id]
            doc.relevance_score = round(scores[doc_id], 4)
            result.append(doc)
        return result

    # ── Dedup ───────────────────────────────────────────────────

    def _dedup(self, docs: list[RankedDocument]) -> list[RankedDocument]:
        """Remove duplicates by exact title match (case-insensitive)."""
        seen_titles: set[str] = set()
        unique = []
        for doc in docs:
            normalized = doc.title.strip().lower()
            if normalized not in seen_titles:
                seen_titles.add(normalized)
                unique.append(doc)
        return unique


def _make_citation_key(authors: list[str], year: Optional[int]) -> str:
    """Generate citation key like 'Smith2024' or 'Smith_Jones2024'."""
    if not authors:
        return f"Unknown{year or ''}"
    last_names = []
    author_list = list(authors)[:2]
    for a in author_list:
        parts = str(a).split()
        last_names.append(parts[-1] if parts else "Unknown")
    key = "_".join(last_names)
    if year:
        key += str(year)
    return key
