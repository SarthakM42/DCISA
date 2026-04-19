"use server";

import { prisma } from "@/lib/db/prisma";
import { getNeo4jSession } from "@/lib/db/neo4j";
import { connectToMongoDB } from "@/lib/db/mongodb";
import { GitHubAuditModel, type GitHubAudit } from "@/lib/db/githubAudit";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Derives a flat list of unique skill strings from a GitHubAudit payload.
 *
 * Sources used (in order of signal strength):
 *  1. Primary language of each repository (e.g. "TypeScript")
 *  2. GitHub Topics declared on the repo (e.g. "nextjs", "graphql")
 *
 * Extend this function to add NLP-based extraction from README content, etc.
 */
function extractSkills(audit: GitHubAudit): string[] {
  const skillSet = new Set<string>();

  for (const repo of audit.rawRepos) {
    if (repo.language) {
      skillSet.add(repo.language.trim());
    }
    for (const topic of repo.topics ?? []) {
      // Normalise kebab-case topics → Title Case for consistency in Neo4j
      const normalised = topic
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      skillSet.add(normalised.trim());
    }
  }

  return Array.from(skillSet).filter(Boolean);
}

/**
 * Naïve score calculation.
 * Replace with your own weighted algorithm (stars, languages breadth, etc.)
 */
function calculateGlobalScore(audit: GitHubAudit): number {
  const repoCount = audit.rawRepos.length;
  const skillCount = audit.skills.length;
  const totalStars = audit.rawRepos.reduce(
    (acc, r) => acc + (r.stargazers_count ?? 0),
    0
  );

  const raw = repoCount * 2 + skillCount * 3 + Math.log1p(totalStars) * 5;
  return Math.min(100, Math.round(raw));
}

// ---------------------------------------------------------------------------
// Action result type
// ---------------------------------------------------------------------------

export type ProcessAuditResult =
  | { success: true; mongoId: string; globalScore: number; skillsFound: string[] }
  | { success: false; error: string };

// ---------------------------------------------------------------------------
// Server Action
// ---------------------------------------------------------------------------

/**
 * `processUserAudit`
 *
 * Orchestrates the triple-database write pipeline:
 *
 *  Step 1 – MongoDB (Data Lake)
 *    Persist the raw GitHub payload so it can be re-processed later without
 *    hitting the GitHub API again.
 *
 *  Step 2 – Neo4j (Knowledge Graph)
 *    MERGE the User node and each extracted Skill node, then create
 *    HAS_SKILL relationships. Using MERGE prevents duplicates on repeat audits.
 *
 *  Step 3 – PostgreSQL via Prisma (Source of Truth)
 *    Update the user's globalScore and lastAuditDate so the rest of the
 *    application can read a single authoritative record.
 *
 * The action is intentionally sequential (not Promise.all) so that each step
 * can rely on data produced by the previous one (e.g. skills → score).
 */
export async function processUserAudit(
  auditInput: Omit<GitHubAudit, "skills" | "globalScore">
): Promise<ProcessAuditResult> {
  // ── Derive skills before we start writing ─────────────────────────────────
  const skills = extractSkills({ ...auditInput, skills: [] });

  const audit: GitHubAudit = {
    ...auditInput,
    skills,
    auditDate: new Date().toISOString(),
  };

  // ── Step 1: MongoDB ───────────────────────────────────────────────────────
  let mongoId: string;
  try {
    await connectToMongoDB();

    const doc = await GitHubAuditModel.create(audit);
    mongoId = (doc._id as { toString(): string }).toString();

    console.log(`[Audit] Raw data saved to MongoDB. id=${mongoId}`);
  } catch (err) {
    console.error("[Audit] MongoDB write failed:", err);
    return {
      success: false,
      error: `MongoDB error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // ── Step 2: Neo4j ─────────────────────────────────────────────────────────
  const neo4jSession = getNeo4jSession();
  try {
    /**
     * Cypher strategy:
     *  - MERGE the User so we never create duplicates.
     *  - UNWIND the skills array so a single query handles N skills efficiently.
     *  - MERGE each Skill node and the HAS_SKILL relationship.
     *  - SET the `lastSeen` property on the relationship so we can track
     *    when a skill was most recently observed.
     */
    await neo4jSession.run(
      `
      MERGE (u:User { id: $userId })
      ON CREATE SET u.githubLogin = $githubLogin,
                    u.createdAt   = datetime()
      ON MATCH  SET u.githubLogin = $githubLogin

      WITH u
      UNWIND $skills AS skillName
        MERGE (s:Skill { name: skillName })
        MERGE (u)-[r:HAS_SKILL]->(s)
          ON CREATE SET r.firstSeen = datetime()
          ON MATCH  SET r.lastSeen  = datetime()
      `,
      {
        userId: audit.userId,
        githubLogin: audit.githubLogin,
        skills: audit.skills,
      }
    );

    console.log(
      `[Audit] Neo4j graph updated. userId=${audit.userId}, skills=${audit.skills.length}`
    );
  } catch (err) {
    console.error("[Audit] Neo4j write failed:", err);
    return {
      success: false,
      error: `Neo4j error: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    await neo4jSession.close();
  }

  // ── Step 3: PostgreSQL via Prisma ─────────────────────────────────────────
  let globalScore: number;
  try {
    globalScore = calculateGlobalScore(audit);

    await prisma.user.update({
      where: { id: audit.userId },
      data: {
        globalScore,
        lastAuditDate: new Date(),
      },
    });

    console.log(
      `[Audit] PostgreSQL updated. userId=${audit.userId}, globalScore=${globalScore}`
    );
  } catch (err) {
    console.error("[Audit] PostgreSQL write failed:", err);
    return {
      success: false,
      error: `PostgreSQL error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // ── Done ──────────────────────────────────────────────────────────────────
  return {
    success: true,
    mongoId,
    globalScore,
    skillsFound: audit.skills,
  };
}
