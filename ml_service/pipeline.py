"""
ResearchGPT — Pipeline Orchestrator
Runs the 6-agent research pipeline with status tracking.
All 6 agents fully wired.
"""

import time
import logging
from typing import Optional, Callable, Awaitable

from schemas import (
    PipelineRequest,
    PipelineResponse,
    AgentStepStatus,
    AgentStatus,
    SessionStatus,
    ResearchPlan,
    RankedDocument,
    ExtractedFindings,
    StructuredInsights,
    ResearchOutputs,
)
from agents.planner import PlannerAgent
from agents.retrieval import RetrievalAgent
from agents.analysis import AnalysisAgent
from agents.reasoning import ReasoningAgent
from agents.synthesis import SynthesisAgent
from agents.memory import MemoryAgent

logger = logging.getLogger("researchgpt.pipeline")

AGENT_NAMES = ["planner", "retrieval", "analysis", "reasoning", "synthesis", "memory"]


class ResearchPipeline:
    """
    Orchestrates the 6-agent pipeline for a single research session.
    Each agent step is tracked independently with status + timing.
    """

    def __init__(
        self,
        request: PipelineRequest,
        on_status_update: Optional[Callable[[PipelineResponse], Awaitable[None]]] = None,
        mongo_db=None,
    ):
        self.request = request
        self.on_status_update = on_status_update
        self.mongo_db = mongo_db
        self.start_time = time.time()

        # Agent instances
        self.planner = PlannerAgent()
        self.retrieval = RetrievalAgent(mongo_db=mongo_db)
        self.analysis = AnalysisAgent()
        self.reasoning: ReasoningAgent | None = None  # Created after planner
        self.synthesis = SynthesisAgent()
        self.memory_agent = MemoryAgent()

        # Intermediate state
        self._plan: Optional[ResearchPlan] = None
        self._documents: list[RankedDocument] = []
        self._findings: list[ExtractedFindings] = []
        self._insights: Optional[StructuredInsights] = None
        self._outputs: Optional[ResearchOutputs] = None

        # Initialize all steps as pending
        self.response = PipelineResponse(
            session_id=request.session_id,
            status=SessionStatus.PENDING,
            steps=[
                AgentStepStatus(agent=name, status=AgentStatus.PENDING)
                for name in AGENT_NAMES
            ],
        )

    async def run(self) -> PipelineResponse:
        """
        Execute the full pipeline sequentially.
        Each agent's output feeds into the next agent's input.
        """
        self.response.status = SessionStatus.RUNNING
        await self._emit_status()

        try:
            for step in self.response.steps:
                await self._run_step(step)

            self.response.status = SessionStatus.COMPLETE

        except Exception as e:
            logger.error("Pipeline failed for session %s: %s", self.request.session_id, e)
            self.response.status = SessionStatus.FAILED

        self.response.duration_ms = int((time.time() - self.start_time) * 1000)
        await self._emit_status()
        return self.response

    async def _run_step(self, step: AgentStepStatus) -> None:
        """Run a single agent step with status tracking."""
        step.status = AgentStatus.RUNNING
        step.started_at = time.time()
        await self._emit_status()

        try:
            await self._dispatch_agent(step.agent, step)
            step.status = AgentStatus.DONE
        except Exception as e:
            step.status = AgentStatus.FAILED
            step.error = str(e)
            logger.error("Agent '%s' failed: %s", step.agent, e)
            raise

        step.completed_at = time.time()
        await self._emit_status()

    async def _dispatch_agent(self, agent_name: str, step: AgentStepStatus) -> None:
        """
        Dispatch to the correct agent.
        Agents 1-3 are fully wired; 4-6 are pass-through stubs (Phase 3-4).
        """
        if agent_name == "planner":
            self._plan = await self.planner.run(
                query=self.request.query,
                depth=self.request.depth,
                user_memory=self.request.user_memory,
            )
            if self._plan:
                self.response.research_plan = self._plan
                logger.info("Planner complete: %d sub-tasks", len(self._plan.sub_tasks))
            step.provider = "grok"  # Planner uses grok-3

        elif agent_name == "retrieval":
            if self._plan is None:
                raise RuntimeError("Planner must run before Retrieval")
            self._documents = await self.retrieval.run(self._plan)
            self.response.documents = self._documents
            step.provider = "none"  # Retrieval is pure search
            logger.info("Retrieval complete: %d documents", len(self._documents))

        elif agent_name == "analysis":
            if not self._documents:
                logger.warning("No documents to analyze — skipping")
                self._findings = []
            else:
                self._findings = await self.analysis.run(self._documents)
            self.response.findings = self._findings
            step.provider = "grok"  # Analysis uses grok-3-mini
            logger.info("Analysis complete: %d findings", len(self._findings))

        elif agent_name == "reasoning":
            if not self._findings:
                logger.warning("No findings for reasoning — skipping")
                self._insights = StructuredInsights()
            else:
                self.reasoning = ReasoningAgent(research_plan=self._plan)
                self._insights = await self.reasoning.run(self._findings)
            if self._insights:
                self.response.insights = self._insights
                logger.info("Reasoning complete: %d contradictions, %d gaps",
                            len(self._insights.contradictions),
                            len(self._insights.research_gaps))

        elif agent_name == "synthesis":
            insights = self._insights or StructuredInsights()
            self._outputs = await self.synthesis.run(self._findings, insights)
            if self._outputs:
                self.response.outputs = self._outputs
                logger.info("Synthesis complete: review=%d chars",
                            len(self._outputs.literature_review))

        elif agent_name == "memory":
            memory_result = await self.memory_agent.run(
                query=self.request.query,
                plan=self._plan,
                findings=self._findings,
                insights=self._insights,
                outputs=self._outputs,
            )
            self.response.memory = memory_result
            step.provider = "grok"  # Memory uses grok-3-mini
            logger.info("Memory complete: summary=%d chars", len(memory_result.session_summary))
        else:
            logger.warning("Unknown agent: %s", agent_name)

    async def _emit_status(self) -> None:
        """Emit current pipeline status via callback (WebSocket streaming)."""
        if self.on_status_update:
            try:
                await self.on_status_update(self.response)
            except Exception as e:
                logger.warning("Status emission failed: %s", e)
