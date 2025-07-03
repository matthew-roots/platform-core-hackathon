import log from "encore.dev/log";
import { appMeta } from "encore.dev";
import { SQLDatabase } from "encore.dev/storage/sqldb";
import { Prisma, PrismaClient } from "@/db/client/client";
import { PrismaPg } from "@prisma/adapter-pg";

const environment = appMeta().environment;

const CoreDB = new SQLDatabase("core", {
  migrations: {
    path: "./migrations",
    source: "prisma",
  },
});

const adapter = new PrismaPg({ connectionString: CoreDB.connectionString });

const prisma = new PrismaClient({
  adapter,
  errorFormat: "pretty",
  log: [
    {
      emit: "event",
      level: "query",
    },
    {
      emit: "event",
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

if (environment.type !== "test") {
  prisma.$on("error" as never, (event: Prisma.LogEvent) => {
    log.error(`prisma:error`, {
      message: event.message,
      target: event.target,
    });
  });
}

prisma.$on("query" as never, (event: Prisma.QueryEvent) => {
  log.trace(`prisma:query`, {
    query: event.query.replace(/\"/g, ""), // Replace double quotes with single quotes for better readability
    // Need to update logging of params to avoid leaking sensitive data
    params: JSON.parse(event.params),
    duration: event.duration,
  });
});

export { prisma, Prisma };
