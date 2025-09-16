import log from "encore.dev/log";
import { ManagedIdentityCredential } from "@azure/identity";
import "@/db/azure-logger";
import { appMeta } from "encore.dev";
import { SQLDatabase } from "encore.dev/storage/sqldb";
import { Prisma, PrismaClient } from "@/db/client/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { secret } from "encore.dev/config";

const CoreDB = new SQLDatabase("core", {
  migrations: {
    path: "./migrations",
    source: "prisma",
  },
});

const connectionString = CoreDB.connectionString;
const environment = appMeta().environment;

const host = secret("CORE_DB_HOST");
const port = secret("CORE_DB_PORT");
const database = secret("CORE_DB_NAME");

const user = secret("CORE_DB_USER");

let adapter: PrismaPg | undefined;

if (environment.type !== "test" && environment.name !== "local") {
  // For production-like environments, use Azure AD token for authentication.
  // This approach uses a password function with pg.Pool to automatically
  // refresh the short-lived access token whenever a new connection is needed.
  const credential = new ManagedIdentityCredential();

  log.info("Using Azure AD token for database connection");

  adapter = new PrismaPg({
    host: host(),
    port: port(),
    user: user(),
    database: database(),
    ssl: true,
    password: async () => {
      try {
        log.info("Using Azure AD token for database connection");
        const databaseScope =
          "https://ossrdbms-aad.database.windows.net/.default";
        const { token } = await credential.getToken(databaseScope);
        log.info("Successfully obtained Azure AD token");
        return token;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        log.error("Failed to obtain Azure AD token", { error: errorMessage });
        throw error;
      }
    },
  });
} else {
  // For local, test, and Docker environments, use the direct connection string from Encore
  log.info("Using direct connection string for database connection", {
    environment: environment.type,
    name: environment.name,
    connectionString,
  });
  adapter = undefined; // Don't use adapter for local environments
}

// What wouldn't you do to get 100% coverage with conditional logic that you can't test?
const errorTarget: Record<string, "stdout" | "event"> = {
  ephemeral: "stdout",
  development: "stdout",
  production: "stdout",
  test: "event",
};

const prisma = new PrismaClient({
  ...(adapter && { adapter }),
  errorFormat: "pretty",
  log: [
    {
      emit: "event",
      level: "query",
    },
    {
      emit: errorTarget[environment.type] || "stdout",
      level: "error",
    },
    {
      emit: "stdout",
      level: "info",
    },
    {
      emit: "stdout",
      level: "warn",
    },
  ],
});

prisma.$on("query" as never, (event: Prisma.QueryEvent) => {
  log.trace(`prisma:query`, {
    query: event.query.replace(/\"/g, ""), // Replace double quotes with single quotes for better readability
    // Need to update logging of params to avoid leaking sensitive data
    params: JSON.parse(event.params),
    duration: event.duration,
  });
});

export { prisma, Prisma };
