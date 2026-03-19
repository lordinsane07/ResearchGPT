"""
ResearchGPT — Agent 6: Memory
Session summarization, topic graph updates, and user expertise vector.
Uses grok-3-mini for efficient summarization.
"""

import json
import logging
from typing import Optional

from llm_router import call_llm, GROQ_8B
from nomic_embed import embed
from schemas import (
    ExtractedFindings,
    StructuredInsights,
    ResearchPlan,
    ResearchOutputs,
    UpdatedMemory,
    TopicGraphDelta,
)

logger = logging.getLogger("researchgpt.agents.memory")

SUMMARY_PROMPT = """You are a memory agent. Summarize this completed research session in 3-5 concise sentences.

Include:
- The main research question
- Key findings and their significance
- Any contradictions or gaps discovered
- The depth and scope of the research

Return ONLY a plain text summary, no JSON, no markdown."""

TOPIC_GRAPH_PROMPT = """Given a research session's themes and findings, extract new topics and relationships for a knowledge graph.

Return JSON:
{
  "new_nodes": [{"id": "topic_slug", "label": "Topic Name", "type": "topic|method|concept"}],
  "new_edges": [{"source": "topic_a", "target": "topic_b", "relation": "related_to|subtopic_of|uses"}]
}

Only include genuinely new or notable topics. Be selective — 3-8 nodes max.
Return ONLY valid JSON."""


class MemoryAgent:
    """Summarizes sessions and updates user knowledge graph + expertise."""

    async def run(
        self,
        query: str,
        plan: Optional[ResearchPlan],
        findings: list[ExtractedFindings],
        insights: Optional[StructuredInsights],
        outputs: Optional[ResearchOutputs],
    ) -> UpdatedMemory:
        logger.info("Memory agent: processing session with %d findings", len(findings))

        # Build session context for summarization
        context = self._build_context(query, plan, findings, insights)

        # Run summarization and topic extraction in parallel
        import asyncio
        summary_task = self._summarize_session(context)
        graph_task = self._extract_topics(findings)
        expertise_task = self._update_expertise(query, findings)

        results = await asyncio.gather(summary_task, graph_task, expertise_task, return_exceptions=True)

        summary = results[0] if isinstance(results[0], str) else f"Research session on: {query}"
        graph_delta = results[1] if isinstance(results[1], TopicGraphDelta) else TopicGraphDelta()
        expertise = results[2] if isinstance(results[2], dict) else {}

        if isinstance(results[0], Exception):
            logger.warning("Session summarization failed: %s", results[0])
        if isinstance(results[1], Exception):
            logger.warning("Topic extraction failed: %s", results[1])
        if isinstance(results[2], Exception):
            logger.warning("Expertise update failed: %s", results[2])

        memory = UpdatedMemory(
            session_summary=summary,
            topic_graph_delta=graph_delta,
            updated_expertise_profile=expertise,
        )

        logger.info(
            "Memory complete: summary=%d chars, %d new nodes, %d new edges",
            len(memory.session_summary),
            len(memory.topic_graph_delta.new_nodes),
            len(memory.topic_graph_delta.new_edges),
        )
        return memory

    def _build_context(
        self,
        query: str,
        plan: Optional[ResearchPlan],
        findings: list[ExtractedFindings],
        insights: Optional[StructuredInsights],
    ) -> str:
        """Build context for session summarization."""
        parts = [f"Research Query: {query}"]

        if plan:
            parts.append(f"Sub-tasks: {', '.join(plan.sub_tasks[:5])}")
            parts.append(f"Depth: {plan.expected_depth.value}")

        findings_context = list(findings)[:8]
        for f in findings_context:
            parts.append(f"- {f.document_title}: {'; '.join(f.key_findings[:2])}")

        if insights:
            if insights.contradictions:
                parts.append(f"\nContradictions found: {len(insights.contradictions)}")
            if insights.research_gaps:
                parts.append(f"Research gaps: {', '.join(insights.research_gaps[:3])}")

        return "\n".join(parts)

    async def _summarize_session(self, context: str) -> str:
        """Generate a 3-5 sentence session summary using grok-3-mini."""
        result = await call_llm(
            f"Research session to summarize:\n\n{context}",
            system_prompt=SUMMARY_PROMPT,
            model=GROQ_8B,
            timeout=20.0,
        )
        return result["content"].strip()

    async def _extract_topics(self, findings: list[ExtractedFindings]) -> TopicGraphDelta:
        """Extract new topics and relationships for the knowledge graph."""
        if not findings:
            return TopicGraphDelta()

        # Collect all themes
        findings_slice = list(findings)[:10]
        themes_text = "\n".join(
            f"- {f.document_title}: themes={', '.join(f.themes)}"
            for f in findings_slice
        )

        result = await call_llm(
            f"Research findings themes:\n{themes_text}",
            system_prompt=TOPIC_GRAPH_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=20.0,
        )

        try:
            raw = json.loads(result["content"])
            return TopicGraphDelta(
                new_nodes=raw.get("new_nodes", []),
                new_edges=raw.get("new_edges", []),
            )
        except json.JSONDecodeError:
            logger.warning("Topic extraction returned invalid JSON")
            return TopicGraphDelta()

    async def _update_expertise(self, query: str, findings: list[ExtractedFindings]) -> dict:
        """Update user expertise profile based on session topics."""
        # Collect unique themes from this session
        session_themes = set()
        for f in findings:
            session_themes.update(f.themes)

        # Build expertise delta
        expertise = {
            "session_topics": list(session_themes),
            "documents_analyzed": len(findings),
            "depth_indicator": "deep" if len(findings) > 10 else "standard" if len(findings) > 5 else "surface",
        }

        # Generate expertise embedding from the query
        try:
            query_embedding = await embed(query)
            expertise["query_embedding"] = query_embedding[:10]  # Store truncated for profile
        except Exception:
            pass

        return expertise
