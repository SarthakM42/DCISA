import { PrismaClient } from "@prisma/client";

/**
 * Singleton pattern for PrismaClient.
 *
 * In Next.js development, `fast refresh` re-executes module-level code on
 * every save. Without the global singleton guard, each refresh opens a new
 * PrismaClient instance (and therefore a new connection pool) until the
 * database refuses new connections.
 *
 * The `globalThis` object persists across hot-reloads in the Node.js process,
 * so we stash the instance there in non-production environments.
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
