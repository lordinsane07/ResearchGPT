/**
 * ResearchGPT — MongoDB Connection & Models
 * Mongoose schemas for users, research_sessions, documents, memory_store.
 */

import mongoose, { Schema, Document, Types } from "mongoose";
import dotenv from "dotenv";

dotenv.config();

// ── Connection ──────────────────────────────────────────────────

let isConnected = false;

export async function connectMongo(): Promise<void> {
  if (isConnected) return;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI not set in environment");
  }

  try {
    await mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    isConnected = true;
    console.log("[MongoDB] Connected successfully");
  } catch (err) {
    console.error("[MongoDB] Connection failed:", err);
    throw err;
  }
}

// ── User Schema ─────────────────────────────────────────────────

export interface IUser extends Document {
  email: string;
  hashedPassword: string;
  researchProfile: {
    expertiseAreas: string[];
    preferredOutputFormat: string;
    totalSessions: number;
    topicHistory: string[];
  };
  createdAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, index: true },
    hashedPassword: { type: String, required: true },
    researchProfile: {
      expertiseAreas: { type: [String], default: [] },
      preferredOutputFormat: { type: String, default: "literature_review" },
      totalSessions: { type: Number, default: 0 },
      topicHistory: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", userSchema);

// ── Research Session Schema ─────────────────────────────────────

export interface IResearchSession extends Document {
  userId: Types.ObjectId;
  query: string;
  researchPlan: Record<string, unknown> | null;
  findings: Record<string, unknown>[];
  insights: Record<string, unknown> | null;
  outputs: {
    literatureReview: string;
    researchGaps: string[];
    comparativeAnalysis: Record<string, unknown> | null;
    citationMatrix: Record<string, unknown>[][] | null;
    fullReport: string;
  };
  status: "pending" | "running" | "complete" | "failed";
  depth: "surface" | "standard" | "deep";
  durationMs: number | null;
  createdAt: Date;
}

const researchSessionSchema = new Schema<IResearchSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    query: { type: String, required: true },
    researchPlan: { type: Schema.Types.Mixed, default: null },
    findings: { type: Schema.Types.Mixed, default: [] },
    insights: { type: Schema.Types.Mixed, default: null },
    outputs: {
      literatureReview: { type: String, default: "" },
      researchGaps: { type: [String], default: [] },
      comparativeAnalysis: { type: Schema.Types.Mixed, default: null },
      citationMatrix: { type: Schema.Types.Mixed, default: null },
      fullReport: { type: String, default: "" },
    },
    status: {
      type: String,
      enum: ["pending", "running", "complete", "failed"],
      default: "pending",
    },
    depth: {
      type: String,
      enum: ["surface", "standard", "deep"],
      default: "standard",
    },
    durationMs: { type: Number, default: null },
  },
  { timestamps: true }
);

// Text index for query search
researchSessionSchema.index({ query: "text" });

export const ResearchSession = mongoose.model<IResearchSession>(
  "ResearchSession",
  researchSessionSchema
);

// ── Document Schema ─────────────────────────────────────────────

export interface IDocument extends Document {
  title: string;
  authors: string[];
  year: number | null;
  source: string;
  content: string;
  chunks: string[];
  embedding: number[];
  metadata: Record<string, unknown>;
  uploadedBy: Types.ObjectId;
  createdAt: Date;
}

const documentSchema = new Schema<IDocument>(
  {
    title: { type: String, required: true },
    authors: { type: [String], default: [] },
    year: { type: Number, default: null },
    source: { type: String, default: "" },
    content: { type: String, default: "" },
    chunks: { type: [String], default: [] },
    embedding: { type: [Number], default: [] },
    metadata: { type: Schema.Types.Mixed, default: {} },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  },
  { timestamps: true }
);

export const DocumentModel = mongoose.model<IDocument>("Document", documentSchema);

// ── Memory Store Schema ─────────────────────────────────────────

export interface IMemoryStore extends Document {
  userId: Types.ObjectId;
  sessionSummaries: string[];
  topicGraph: {
    nodes: Record<string, unknown>[];
    edges: Record<string, unknown>[];
  };
  userExpertiseVector: number[];
  updatedAt: Date;
}

const memoryStoreSchema = new Schema<IMemoryStore>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    sessionSummaries: { type: [String], default: [] },
    topicGraph: {
      nodes: { type: Schema.Types.Mixed, default: [] },
      edges: { type: Schema.Types.Mixed, default: [] },
    },
    userExpertiseVector: { type: [Number], default: [] },
  },
  { timestamps: true }
);

export const MemoryStore = mongoose.model<IMemoryStore>("MemoryStore", memoryStoreSchema);
