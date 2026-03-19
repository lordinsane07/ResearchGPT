"""
ResearchGPT — Agent 4: Reasoning
Contradiction detection, consensus identification, evidence graph, and gap analysis.
Uses grok-3 for deep reasoning and Nomic embeddings for claim similarity.
"""

import asyncio
import json
import logging
from typing import Optional

from llm_router import call_llm, GROQ_70B, GROQ_8B
from nomic_embed import embed
from schemas import (
    ExtractedFindings,
    StructuredInsights,
    Contradiction,
    Consensus,
    EvidenceGraph,
    ResearchPlan,
)

logger = logging.getLogger("researchgpt.agents.reasoning")

CONTRADICTION_SYSTEM_PROMPT = """You are a reasoning agent that detects contradictions and consensus among research findings.

Given a list of claims from different research documents, identify:

1. contradictions: Pairs of claims that directly contradict each other
2. consensus: Claims supported by multiple sources
3. research_gaps: Topics or questions the findings do NOT adequately cover

For each contradiction, provide:
- claim_a, claim_b: The two contradicting claims
- source_a, source_b: The document titles they come from
- similarity_score: How closely related the topics are (0.0–1.0)

For each consensus item:
- claim: The agreed-upon finding
- supporting_sources: List of document titles that support it
- strength: Confidence score (0.0–1.0) based on number and quality of sources

Return ONLY valid JSON matching this structure:
{
  "contradictions": [...],
  "consensus": [...],
  "research_gaps": [...]
}"""

EVIDENCE_GRAPH_PROMPT = """Given these research findings, create an evidence graph.

Nodes should be: documents, key claims, and themes.
Edges connect: document→claim (contains), claim→claim (supports/contradicts), claim→theme (belongs_to).

Return JSON:
{
  "nodes": [{"id": "...", "label": "...", "type": "document|claim|theme"}],
  "edges": [{"source": "...", "target": "...", "relation": "contains|supports|contradicts|belongs_to"}]
}"""


class ReasoningAgent:
    """Detects contradictions, consensus, builds evidence graph, identifies gaps."""

    def __init__(self, research_plan: Optional[ResearchPlan] = None):
        self.research_plan = research_plan

    async def run(self, findings: list[ExtractedFindings]) -> StructuredInsights:
        if not findings:
            logger.info("No findings to reason over")
            return StructuredInsights()

        logger.info("Reasoning over %d document findings", len(findings))

        # Collect all claims for analysis
        all_claims = []
        for f in findings:
            for claim in f.key_findings:
                all_claims.append({
                    "claim": claim,
                    "source": f.document_title,
                    "document_id": f.document_id,
                })

        logger.info("Total claims to analyze: %d", len(all_claims))

        # Run contradiction/consensus detection and evidence graph in parallel
        contra_task = self._detect_contradictions_and_consensus(all_claims, findings)
        graph_task = self._build_evidence_graph(findings)
        gap_task = self._identify_gaps(findings)

        results = await asyncio.gather(contra_task, graph_task, gap_task, return_exceptions=True)

        # Parse results
        contra_result = results[0] if not isinstance(results[0], BaseException) else ([], [], [])
        graph_result = results[1] if isinstance(results[1], EvidenceGraph) else EvidenceGraph()
        gap_result = results[2] if isinstance(results[2], list) else []

        if isinstance(results[0], BaseException):
            logger.warning("Contradiction detection failed: %s", results[0])
        if isinstance(results[1], BaseException):
            logger.warning("Evidence graph failed: %s", results[1])
        if isinstance(results[2], BaseException):
            logger.warning("Gap analysis failed: %s", results[2])

        contradictions, consensus, llm_gaps = contra_result
        # Merge LLM-detected gaps with coverage-based gaps
        all_gaps = list(set((llm_gaps if isinstance(llm_gaps, list) else []) + (gap_result if isinstance(gap_result, list) else [])))

        insights = StructuredInsights(
            contradictions=contradictions,
            consensus=consensus,
            evidence_graph=graph_result,
            research_gaps=all_gaps,
        )

        logger.info(
            "Reasoning complete: %d contradictions, %d consensus, %d gaps, %d graph nodes",
            len(insights.contradictions),
            len(insights.consensus),
            len(insights.research_gaps),
            len(insights.evidence_graph.nodes),
        )
        return insights

    async def _detect_contradictions_and_consensus(
        self,
        claims: list[dict],
        findings: list[ExtractedFindings],
    ) -> tuple[list[Contradiction], list[Consensus], list[str]]:
        """Use grok-3 to detect contradictions and consensus among claims."""
        if len(claims) < 2:
            return [], [], []

        # Format claims for the LLM
        claims_slice = list(claims)[:50]
        claims_text = "\n".join(
            f"- [{c['source']}]: {c['claim']}" for c in claims_slice
        )

        prompt = f"""Here are {len(claims)} research claims from different documents:

{claims_text}

Analyze these claims for contradictions, consensus, and research gaps."""

        result = await call_llm(
            prompt,
            system_prompt=CONTRADICTION_SYSTEM_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=45.0,
        )

        try:
            raw = json.loads(result["content"])
        except json.JSONDecodeError:
            logger.warning("Reasoning LLM returned invalid JSON")
            return [], [], []

        # Parse contradictions
        contradictions = []
        for c in raw.get("contradictions", []):
            contradictions.append(Contradiction(
                claim_a=c.get("claim_a", ""),
                claim_b=c.get("claim_b", ""),
                source_a=c.get("source_a", ""),
                source_b=c.get("source_b", ""),
                similarity_score=float(c.get("similarity_score", 0.0)),
            ))

        # Parse consensus
        consensus = []
        for c in raw.get("consensus", []):
            consensus.append(Consensus(
                claim=c.get("claim", ""),
                supporting_sources=c.get("supporting_sources", []),
                strength=float(c.get("strength", 0.0)),
            ))

        gaps = []
        for g in raw.get("research_gaps", []):
            if isinstance(g, str):
                gaps.append(g)
            elif isinstance(g, dict) and g:
                gaps.append(str(list(g.values())[0]))
            else:
                gaps.append(str(g))
                
        return contradictions, consensus, gaps

    async def _build_evidence_graph(self, findings: list[ExtractedFindings]) -> EvidenceGraph:
        """Build an evidence graph connecting documents, claims, and themes."""
        # Format findings for the LLM
        findings_text = ""
        findings_slice = list(findings)[:15]
        for f in findings_slice:
            findings_text += f"\n## {f.document_title}\n"
            findings_text += f"Themes: {', '.join(f.themes)}\n"
            findings_text += f"Key findings: {'; '.join(f.key_findings[:3])}\n"

        result = await call_llm(
            f"Research findings:\n{findings_text}",
            system_prompt=EVIDENCE_GRAPH_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=30.0,
        )

        try:
            raw = json.loads(result["content"])
            return EvidenceGraph(
                nodes=raw.get("nodes", []),
                edges=raw.get("edges", []),
            )
        except (json.JSONDecodeError, Exception) as e:
            logger.warning("Evidence graph parsing failed: %s", e)
            return EvidenceGraph()

    async def _identify_gaps(self, findings: list[ExtractedFindings]) -> list[str]:
        """Identify gaps by comparing research plan sub-tasks against findings coverage."""
        if not self.research_plan:
            return []

        # Check which sub-tasks have fewer than 2 supporting findings
        gaps = []
        all_themes = set()
        for f in findings:
            all_themes.update(t.lower() for t in f.themes)

        if self.research_plan and self.research_plan.sub_tasks:
            for sub_task in self.research_plan.sub_tasks:
                sub_words = set(sub_task.lower().split())
                # Simple keyword overlap check
                overlap = sub_words & all_themes
                if len(overlap) < 2:
                    gaps.append(f"Insufficient coverage: {sub_task}")

        return gaps
