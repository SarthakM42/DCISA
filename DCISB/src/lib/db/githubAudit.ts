import mongoose, { Schema, Document, Model } from "mongoose";

// ---------------------------------------------------------------------------
// TypeScript Interface
// ---------------------------------------------------------------------------

/**
 * Represents a single GitHub repository returned by the GitHub API.
 * Typed loosely so the raw JSON can be stored without a rigid schema.
 */
export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics: string[];
  updated_at: string;
  [key: string]: unknown; // allow any additional GitHub fields
}

/**
 * Core audit object that travels through the triple-database pipeline.
 *
 * - `rawRepos`   → stored as-is in MongoDB (schema-less data lake)
 * - `skills`     → extracted and written to Neo4j (knowledge graph)
 * - `globalScore`→ written back to PostgreSQL (source of truth)
 */
export interface GitHubAudit {
  /** Internal user ID that maps to the PostgreSQL `User.id` */
  userId: string;
  /** GitHub login handle, e.g. "torvalds" */
  githubLogin: string;
  /** ISO-8601 timestamp when the audit was triggered */
  auditDate: string;
  /** Raw repository objects from the GitHub List Repos endpoint */
  rawRepos: GitHubRepo[];
  /**
   * Derived skill names extracted from repo languages, topics, etc.
   * Populated before writing to Neo4j.
   */
  skills: string[];
  /**
   * Calculated score (0–100) written back to PostgreSQL after analysis.
   * Optional because it may not exist before the audit completes.
   */
  globalScore?: number;
}

// ---------------------------------------------------------------------------
// Mongoose Schema & Model (MongoDB / Data Lake)
// ---------------------------------------------------------------------------

/**
 * The Mongoose Document type merges the GitHubAudit interface with
 * Mongoose's Document type to give full type-safety on the model.
 */
export interface GitHubAuditDocument extends GitHubAudit, Document {}

const GitHubAuditSchema = new Schema<GitHubAuditDocument>(
  {
    userId: { type: String, required: true, index: true },
    githubLogin: { type: String, required: true },
    auditDate: { type: String, required: true },
    rawRepos: { type: Schema.Types.Mixed, required: true },
    skills: { type: [String], required: true },
    globalScore: { type: Number },
  },
  {
    // Preserve any extra fields from the GitHub API that we didn't model
    strict: false,
    timestamps: true,
  }
);

/**
 * Prevent Mongoose from re-registering the model during hot-reload.
 * `mongoose.models.GitHubAudit` is truthy after the first compile.
 */
export const GitHubAuditModel: Model<GitHubAuditDocument> =
  (mongoose.models.GitHubAudit as Model<GitHubAuditDocument>) ??
  mongoose.model<GitHubAuditDocument>("GitHubAudit", GitHubAuditSchema);
