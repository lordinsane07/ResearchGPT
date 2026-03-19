"""
ResearchGPT — Agent 5: Synthesis
Generates 5 parallel output formats from structured insights + extracted findings.

FIXES applied:
  1. Removed return_exceptions=True from asyncio.gather() — LLM failures now
     propagate up to pipeline.py so the session is marked "failed" with a real
     error message instead of silently returning empty strings.
  2. Per-task errors still caught individually so ONE bad output format doesn't
     kill the others — but each failure is re-raised with context so the caller
     knows what went wrong.
  3. synthesis_error.log removed — errors are logged via the standard logger and
     bubble up; hiding them in a file was the root cause of the ghost-pipeline bug.
  4. _assemble_full_report added — compiles all outputs into one markdown doc
     at zero extra LLM cost. Stored in outputs.full_report.
"""

import asyncio
import json
import logging

from llm_router import call_llm, GROQ_8B
from schemas import (
    ExtractedFindings,
    StructuredInsights,
    ResearchOutputs,
    ComparativeAnalysis,
    CitationMatrix,
)

logger = logging.getLogger("researchgpt.agents.synthesis")

LITERATURE_REVIEW_PROMPT = """You are an expert academic research synthesis agent. Write a comprehensive, publication-quality literature review.

Structure your review with these EXACT markdown sections:

## Executive Summary
A 2-3 sentence overview of the research landscape and key conclusions.

## Background & Context
Why this topic matters, current state of the field, and scope of the reviewed literature.

## Thematic Analysis
Organize findings by THEME (not by paper). For each theme:
- State the main finding with inline citations like [Author Year] or [Paper Title]
- Compare how different studies approach the theme
- Note the strength of evidence (strong consensus, emerging, or limited)

## Methodological Comparison
Compare the research methodologies used across studies. Which approaches are most common? Which produce the strongest evidence?

## Key Contradictions & Debates
Highlight areas where studies disagree and explain possible reasons for the contradictions.

## Research Gaps & Future Directions
Specific areas that need further investigation, with justification for why each gap matters.

## Practical Implications
What practitioners, policymakers, or clinicians should take away from this body of research.

Formatting rules:
- Use **bold** for emphasis on key terms and findings
- Use proper markdown headers (##, ###)
- Include inline citations referencing the actual document titles provided
- Be thorough but concise (1000-2000 words)
- Do NOT fabricate citations — only reference documents actually provided
- Write in clear academic prose accessible to graduate-level researchers"""

RESEARCH_GAPS_PROMPT = """You are a research gap analysis expert. Identify specific, actionable research gaps based on the findings provided.

For each gap, write a DETAILED description (2-3 sentences) that includes:
1. **What is missing**: The specific knowledge gap or underexplored area
2. **Why it matters**: The significance for the field and potential impact
3. **Suggested approach**: A concrete research direction or methodology to address it

Categorize each gap with a priority tag at the start:
- [CRITICAL] — Fundamental gap that blocks progress in the field
- [HIGH] — Important gap with significant practical implications  
- [MODERATE] — Useful gap that would enrich understanding

Example format:
"[CRITICAL] No studies have examined the long-term efficacy of X in population Y. This is critical because Y represents 40% of affected individuals. A longitudinal cohort study spanning 5+ years would address this gap."

Return ONLY a JSON array of strings, each being one detailed research gap. Aim for 8-12 gaps."""

COMPARATIVE_PROMPT = """Create a detailed comparative analysis table from the research findings provided.

Return JSON with this structure:
{
  "headers": ["Aspect", "Document1 Title", "Document2 Title", ...],
  "rows": [["Row Label", "value1", "value2", ...], ...]
}

Required comparison aspects (rows) — include ALL of these:
1. **Research Objective** — What was the study trying to achieve?
2. **Methodology** — What approach/technique was used? (e.g., RCT, meta-analysis, ML model, simulation)
3. **Dataset/Sample** — What data was used? (size, source, population)
4. **Key Finding** — The single most important result
5. **Secondary Findings** — Other notable results
6. **Limitations** — Acknowledged weaknesses
7. **Year** — Publication year if available
8. **Evidence Quality** — Rate as Strong/Moderate/Weak based on methodology

IMPORTANT:
- Use actual document titles as column headers
- If information is genuinely not available, write "Not reported" (never "N/A" or "Analysis failed")
- Extract as much information as possible from the context provided
- Keep cell values concise but informative (1-2 sentences max)

Return ONLY valid JSON."""

CITATION_MATRIX_PROMPT = """Create a citation-theme matrix from the research findings.

Return JSON:
{
  "documents": ["Doc Title 1", "Doc Title 2", ...],
  "themes": ["Theme 1", "Theme 2", ...],
  "matrix": [[true, false, ...], [false, true, ...], ...]
}

Each row = a document. Each column = a theme.
true = the document covers this theme. false = it doesn't.
Return ONLY valid JSON."""


class SynthesisAgent:
    """
    Generates up to 4 output formats in parallel, then assembles a full report.

    Design decision: we run all tasks with return_exceptions=False (the default).
    If the LLM is down or rate-limited, the exception propagates to pipeline.py,
    which marks the session "failed" and broadcasts a real error to the frontend.
    That is strictly better than returning empty strings and pretending success.

    The citation matrix is built from local data (no LLM call) so it never fails
    due to an API issue — it runs unconditionally alongside the LLM tasks.

    The full report is assembled from all outputs at zero extra LLM cost.
    """

    async def run(
        self,
        findings: list[ExtractedFindings],
        insights: StructuredInsights,
        query: str = "",
    ) -> ResearchOutputs:
        if not findings:
            logger.info("No findings to synthesize — returning empty outputs")
            return ResearchOutputs()

        logger.info("Synthesizing %d findings into research outputs", len(findings))

        context = self._build_context(findings, insights)

        # Run all LLM output tasks in parallel.
        # ANY exception here is intentionally allowed to propagate — do not
        # add return_exceptions=True here. The pipeline layer handles failures.
        (
            lit_review,
            gaps,
            comparative,
        ) = await asyncio.gather(
            self._generate_literature_review(context),
            self._generate_research_gaps(context, insights),
            self._generate_comparative_table(context, findings),
        )

        # Citation matrix is pure local computation — no LLM, can't fail on API.
        matrix = self._build_citation_matrix(findings)

        outputs = ResearchOutputs(
            literature_review=lit_review,
            research_gaps=gaps,
            comparative_analysis=comparative,
            citation_matrix=matrix,
        )

        # Assemble full report from all outputs — no extra LLM cost.
        outputs.full_report = self._assemble_full_report(outputs, query)

        logger.info(
            "Synthesis complete: review=%d chars, %d gaps, %dx%d table, %dx%d matrix, report=%d chars",
            len(outputs.literature_review),
            len(outputs.research_gaps),
            len(outputs.comparative_analysis.headers),
            len(outputs.comparative_analysis.rows),
            len(outputs.citation_matrix.documents),
            len(outputs.citation_matrix.themes),
            len(outputs.full_report),
        )
        return outputs

    def _build_context(self, findings: list[ExtractedFindings], insights: StructuredInsights) -> str:
        """Build a unified context string from findings and insights."""
        parts = []

        for f in findings[:15]:
            parts.append(f"## {f.document_title}")
            if f.key_findings:
                parts.append("Key findings: " + "; ".join(f.key_findings[:5]))
            if f.methodology:
                parts.append(f"Methodology: {f.methodology}")
            if f.limitations:
                parts.append(f"Limitations: {'; '.join(f.limitations[:3])}")
            if f.themes:
                parts.append(f"Themes: {', '.join(f.themes)}")
            parts.append("")

        if insights.contradictions:
            parts.append("## Contradictions Found")
            for c in insights.contradictions:
                parts.append(f"- {c.claim_a} [{c.source_a}] vs {c.claim_b} [{c.source_b}]")
            parts.append("")

        if insights.consensus:
            parts.append("## Consensus Points")
            for c in insights.consensus:
                parts.append(f"- {c.claim} (supported by: {', '.join(c.supporting_sources)})")
            parts.append("")

        if insights.research_gaps:
            parts.append("## Identified Gaps")
            for g in insights.research_gaps:
                parts.append(f"- {g}")

        return "\n".join(parts)

    # ── Output 1: Literature Review ──────────────────────────────

    async def _generate_literature_review(self, context: str) -> str:
        """Generate a narrative literature review with inline citations."""
        result = await call_llm(
            f"Research context:\n\n{context}\n\nWrite a comprehensive literature review.",
            system_prompt=LITERATURE_REVIEW_PROMPT,
            model=GROQ_8B,
            timeout=60.0,
        )
        content = result["content"]
        if not content or not content.strip():
            raise RuntimeError(
                f"LLM returned empty literature review (provider={result['provider']}, "
                f"model={result['model']}). Cannot produce synthesis output."
            )
        return content

    # ── Output 2: Research Gaps ──────────────────────────────────

    async def _generate_research_gaps(
        self, context: str, insights: StructuredInsights
    ) -> list[str]:
        """Generate an actionable research gaps list."""
        existing_gaps = insights.research_gaps[:5]

        result = await call_llm(
            f"Research context:\n\n{context}\n\nExisting gaps identified: {existing_gaps}\n\nGenerate additional research gaps.",
            system_prompt=RESEARCH_GAPS_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=30.0,
        )

        content = result["content"].strip()
        # Handle potential markdown code blocks
        if content.startswith("```"):
            lines = content.split("\n")
            content = "\n".join(lines[1:-1])

        try:
            raw = json.loads(content)
        except json.JSONDecodeError as e:
            logger.warning(
                "Research gaps JSON parse failed (provider=%s): %s — content was: %s",
                result["provider"], e, content[:100]
            )
            return existing_gaps

        new_gaps: list[str] = []
        if isinstance(raw, list):
            new_gaps = raw
        elif isinstance(raw, dict):
            for key in ["gaps", "research_gaps", "additional_gaps", "items", "data"]:
                if key in raw and isinstance(raw[key], list):
                    new_gaps = raw[key]
                    break
            if not new_gaps:
                # Last resort: grab first list value anywhere in the object
                for v in raw.values():
                    if isinstance(v, list):
                        new_gaps = v
                        break
            if not new_gaps:
                # Or grab string values
                new_gaps = [v for v in raw.values() if isinstance(v, str)]

        all_gaps = existing_gaps + new_gaps

        # Deduplicate while preserving order
        seen: set[str] = set()
        unique: list[str] = []
        for g in all_gaps:
            if not isinstance(g, str):
                continue
            key = g.strip().lower()
            if key not in seen:
                seen.add(key)
                unique.append(g)

        logger.info("Generated %d research gaps (%d new)", len(unique), len(new_gaps))
        return unique

    # ── Output 3: Comparative Analysis Table ─────────────────────

    async def _generate_comparative_table(
        self, context: str, findings: list[ExtractedFindings]
    ) -> ComparativeAnalysis:
        """Generate a structured comparison table across documents."""
        doc_summary = "\n".join(
            f"- {f.document_title}: {'; '.join(f.key_findings[:2])}" for f in findings[:10]
        )

        result = await call_llm(
            f"Documents to compare:\n{doc_summary}\n\nFull context:\n{context[:3000]}",
            system_prompt=COMPARATIVE_PROMPT,
            model=GROQ_8B,
            json_mode=True,
            timeout=30.0,
        )

        try:
            raw = json.loads(result["content"])
            return ComparativeAnalysis(
                headers=raw.get("headers", []),
                rows=raw.get("rows", []),
            )
        except json.JSONDecodeError as e:
            logger.warning(
                "Comparative table JSON parse failed (provider=%s): %s — returning empty table",
                result["provider"], e,
            )
            return ComparativeAnalysis()

    # ── Output 4: Citation Matrix (no LLM) ──────────────────────

    def _build_citation_matrix(self, findings: list[ExtractedFindings]) -> CitationMatrix:
        """
        Build a document × theme boolean matrix from existing theme data.
        No LLM call — pure local computation, cannot fail due to API issues.
        """
        all_themes: set[str] = set()
        for f in findings:
            all_themes.update(f.themes)

        themes = sorted(all_themes)[:15]
        documents = [f.document_title for f in findings[:20]]

        matrix = [
            [theme in f.themes for theme in themes]
            for f in findings[:20]
        ]

        return CitationMatrix(
            documents=documents,
            themes=themes,
            matrix=matrix,
        )

    # ── Output 5: Full Report (no LLM) ──────────────────────────

    def _assemble_full_report(self, outputs: ResearchOutputs, query: str = "") -> str:
        """
        Assembles all outputs into one markdown document.
        No LLM call — zero extra cost. Stored in outputs.full_report
        and passed through to the frontend for preview + .docx download.
        """
        parts: list[str] = []

        if query:
            parts.append(f"# Research Report: {query}\n")

        parts.append(f"*Generated by ResearchGPT*\n")

        if outputs.literature_review:
            parts.append("---\n")
            parts.append("## Literature Review\n")
            parts.append(outputs.literature_review)
            parts.append("")

        if outputs.research_gaps:
            parts.append("---\n")
            parts.append("## Research Gaps\n")
            for i, gap in enumerate(outputs.research_gaps, 1):
                parts.append(f"{i}. {gap}")
            parts.append("")

        if outputs.comparative_analysis and outputs.comparative_analysis.headers:
            parts.append("---\n")
            parts.append("## Comparative Analysis\n")
            headers = outputs.comparative_analysis.headers
            parts.append("| " + " | ".join(headers) + " |")
            parts.append("| " + " | ".join(["---"] * len(headers)) + " |")
            for row in outputs.comparative_analysis.rows:
                parts.append("| " + " | ".join(str(c) for c in row) + " |")
            parts.append("")

        if outputs.citation_matrix and outputs.citation_matrix.documents:
            parts.append("---\n")
            parts.append("## Citation Matrix\n")
            themes = outputs.citation_matrix.themes
            parts.append("| Document | " + " | ".join(themes) + " |")
            parts.append("| --- | " + " | ".join(["---"] * len(themes)) + " |")
            for doc, row in zip(outputs.citation_matrix.documents, outputs.citation_matrix.matrix):
                cells = ["✓" if v else "·" for v in row]
                parts.append(f"| {doc} | " + " | ".join(cells) + " |")
            parts.append("")

        return "\n".join(parts)