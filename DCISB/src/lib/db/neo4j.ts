import neo4j, { Driver, Session } from "neo4j-driver";

/**
 * Singleton pattern for the Neo4j Driver.
 *
 * The Neo4j driver manages its own internal connection pool. Creating multiple
 * Driver instances (e.g. on every hot-reload) wastes TCP connections and can
 * exhaust the bolt listener on the server.
 *
 * Required environment variables:
 *   NEO4J_URI      – e.g. bolt://localhost:7687 or neo4j+s://<host>
 *   NEO4J_USER     – e.g. neo4j
 *   NEO4J_PASSWORD – your database password
 */

const globalForNeo4j = globalThis as unknown as {
  neo4jDriver: Driver | undefined;
};

function createDriver(): Driver {
  const uri = process.env.NEO4J_URI;
  const user = process.env.NEO4J_USER;
  const password = process.env.NEO4J_PASSWORD;

  if (!uri || !user || !password) {
    throw new Error(
      "Missing Neo4j environment variables: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD"
    );
  }

  return neo4j.driver(uri, neo4j.auth.basic(user, password), {
    maxConnectionPoolSize: 50,
    connectionAcquisitionTimeout: 30_000,
  });
}

export const neo4jDriver: Driver =
  globalForNeo4j.neo4jDriver ?? createDriver();

if (process.env.NODE_ENV !== "production") {
  globalForNeo4j.neo4jDriver = neo4jDriver;
}

/**
 * Helper – returns a new session. Caller is responsible for closing it.
 *
 * Usage:
 *   const session = getNeo4jSession();
 *   try { await session.run(...) } finally { await session.close() }
 */
export function getNeo4jSession(): Session {
  return neo4jDriver.session();
}
