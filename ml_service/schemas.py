"""
ResearchGPT — Pydantic Schemas
Typed models for all agent inputs/outputs and API contracts.
Every agent validates its output through these models.
"""

from __future__ import annotations

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


# ── Enums ────────────────────────────────────────────────────────

class ResearchDepth(str, Enum):
    SURFACE = "surface"
    STANDARD = "standard"
    DEEP = "deep"


class AgentStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class SessionStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETE = "complete"
    FAILED = "failed"


# ── Agent 1: Planner ────────────────────────────────────────────

class SearchStrategy(BaseModel):
    keywords: list[str] = Field(default_factory=list)
    filters: dict = Field(default_factory=dict)


class ResearchPlan(BaseModel):
    main_question: str
    sub_tasks: list[str] = Field(default_factory=list)
    search_strategy: SearchStrategy = Field(default_factory=SearchStrategy)
    expected_depth: ResearchDepth = ResearchDepth.STANDARD
    estimated_sources: int = 15


# ── Agent 2: Retrieval ──────────────────────────────────────────

class RankedDocument(BaseModel):
    id: str
    title: str
    authors: list[str] = Field(default_factory=list)
    year: Optional[int] = None
    source: str = ""  # "mongodb" | "arxiv" | "semantic_scholar"
    relevance_score: float = 0.0
    snippet: str = ""
    citation_key: str = ""


# ── Agent 3: Analysis ───────────────────────────────────────────

class ExtractedFindings(BaseModel):
    document_id: str
    document_title: str
    key_findings: list[str] = Field(default_factory=list)
    methodology: str = ""
    limitations: list[str] = Field(default_factory=list)
    citations: list[str] = Field(default_factory=list)
    themes: list[str] = Field(default_factory=list)


# ── Agent 4: Reasoning ──────────────────────────────────────────

class Contradiction(BaseModel):
    claim_a: str
    claim_b: str
    source_a: str
    source_b: str
    similarity_score: float = 0.0


class Consensus(BaseModel):
    claim: str
    supporting_sources: list[str] = Field(default_factory=list)
    strength: float = 0.0


class EvidenceGraph(BaseModel):
    nodes: list[dict] = Field(default_factory=list)
    edges: list[dict] = Field(default_factory=list)


class StructuredInsights(BaseModel):
    contradictions: list[Contradiction] = Field(default_factory=list)
    consensus: list[Consensus] = Field(default_factory=list)
    evidence_graph: EvidenceGraph = Field(default_factory=EvidenceGraph)
    research_gaps: list[str] = Field(default_factory=list)


# ── Agent 5: Synthesis ──────────────────────────────────────────

class ComparativeAnalysis(BaseModel):
    headers: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)


class CitationMatrix(BaseModel):
    documents: list[str] = Field(default_factory=list)
    themes: list[str] = Field(default_factory=list)
    matrix: list[list[bool]] = Field(default_factory=list)


class ResearchOutputs(BaseModel):
    literature_review: str = ""
    research_gaps: list[str] = Field(default_factory=list)
    comparative_analysis: ComparativeAnalysis = Field(default_factory=ComparativeAnalysis)
    citation_matrix: CitationMatrix = Field(default_factory=CitationMatrix)
    full_report: str = ""          # ← ADDED: assembled from all outputs, no LLM cost


# ── Agent 6: Memory ─────────────────────────────────────────────

class TopicGraphDelta(BaseModel):
    new_nodes: list[dict] = Field(default_factory=list)
    new_edges: list[dict] = Field(default_factory=list)


class UpdatedMemory(BaseModel):
    session_summary: str = ""
    topic_graph_delta: TopicGraphDelta = Field(default_factory=TopicGraphDelta)
    updated_expertise_profile: dict = Field(default_factory=dict)


# ── Pipeline API contracts ───────────────────────────────────────

class PipelineRequest(BaseModel):
    session_id: str
    user_id: str
    query: str
    depth: ResearchDepth = ResearchDepth.STANDARD
    user_memory: Optional[dict] = None


class AgentStepStatus(BaseModel):
    agent: str
    status: AgentStatus = AgentStatus.PENDING
    started_at: Optional[float] = None
    completed_at: Optional[float] = None
    error: Optional[str] = None
    provider: Optional[str] = None  # "grok" | "gemini"


class PipelineResponse(BaseModel):
    session_id: str
    status: SessionStatus = SessionStatus.PENDING
    steps: list[AgentStepStatus] = Field(default_factory=list)
    research_plan: Optional[ResearchPlan] = None
    documents: list[RankedDocument] = Field(default_factory=list)
    findings: list[ExtractedFindings] = Field(default_factory=list)
    insights: Optional[StructuredInsights] = None
    outputs: Optional[ResearchOutputs] = None
    memory: Optional[UpdatedMemory] = None
    duration_ms: Optional[int] = None