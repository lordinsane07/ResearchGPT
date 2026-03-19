"""
ResearchGPT — Agent 1: Planner
Chain-of-thought decomposition via grok-3.
Breaks a research query into sub-tasks, keywords, and search strategy.
"""

import json
import logging
from typing import Optional

from llm_router import call_llm, GROQ_70B, GROQ_8B
from schemas import ResearchPlan, SearchStrategy, ResearchDepth

logger = logging.getLogger("researchgpt.agents.planner")

SYSTEM_PROMPT = """You are a research planning agent. Your job is to break down a research query into a structured research plan.

Given a research query and depth level, produce a JSON plan with:
- main_question: The core research question restated clearly
- sub_tasks: 3-8 specific sub-questions that, answered together, comprehensively cover the main question
- search_strategy: { "keywords": [...], "filters": {} } — keywords for searching academic databases
- expected_depth: "surface" | "standard" | "deep"
- estimated_sources: integer (5 for surface, 15 for standard, 30 for deep)

Think step-by-step:
1. Identify the domain and sub-domains of the query
2. Break the question into complementary sub-questions
3. Generate varied search keywords (synonyms, related terms, acronyms)
4. Consider temporal filters if the query implies recency

IMPORTANT: Return ONLY valid JSON matching the schema above. No markdown, no explanation."""

MEMORY_CONTEXT_TEMPLATE = """
The user has researched these topics before: {topics}
Their expertise areas: {expertise}
Previous session count: {sessions}

Tailor the research plan to avoid re-covering basics they already know.
Focus on novel angles and recent developments."""


class PlannerAgent:
    """Decomposes a research query into a structured plan using grok-3."""

    async def run(
        self,
        query: str,
        depth: ResearchDepth = ResearchDepth.STANDARD,
        user_memory: Optional[dict] = None,
    ) -> ResearchPlan:
        query_str = str(query)
        logger.info("Planning research: query='%s', depth=%s", query_str[:80], depth.value)

        # Build prompt
        prompt = f"Research query: {query}\nResearch depth: {depth.value}"

        system = SYSTEM_PROMPT
        if user_memory:
            system += MEMORY_CONTEXT_TEMPLATE.format(
                topics=", ".join(user_memory.get("topicHistory", [])[:10]),
                expertise=", ".join(user_memory.get("expertiseAreas", [])),
                sessions=user_memory.get("totalSessions", 0),
            )

        # Call LLM (grok-3 for deep reasoning)
        result = await call_llm(
            prompt,
            system_prompt=system,
            model=GROQ_8B,
            json_mode=True,
            timeout=30.0,
        )

        # Parse response
        try:
            raw = json.loads(result["content"])
        except json.JSONDecodeError as e:
            logger.error("Planner LLM returned invalid JSON: %s", e)
            # Fallback: create a basic plan
            return ResearchPlan(
                main_question=query,
                sub_tasks=[query],
                search_strategy=SearchStrategy(keywords=list(query.split())[:5]),
                expected_depth=depth,
                estimated_sources={"surface": 5, "standard": 15, "deep": 30}.get(depth.value, 15),
            )

        # Validate through Pydantic
        plan = ResearchPlan(
            main_question=raw.get("main_question", query),
            sub_tasks=raw.get("sub_tasks", [query]),
            search_strategy=SearchStrategy(
                keywords=raw.get("search_strategy", {}).get("keywords", list(query.split())[:5]),
                filters=raw.get("search_strategy", {}).get("filters", {}),
            ),
            expected_depth=ResearchDepth(raw.get("expected_depth", depth.value)),
            estimated_sources=raw.get("estimated_sources", 15),
        )

        logger.info(
            "Plan created: %d sub-tasks, %d keywords, depth=%s (provider=%s, %dms)",
            len(plan.sub_tasks),
            len(plan.search_strategy.keywords),
            plan.expected_depth.value,
            result["provider"],
            result["latency_ms"],
        )
        return plan
