import log from "encore.dev/log";
import { SQLDatabase } from "encore.dev/storage/sqldb";
import { Prisma, PrismaClient } from "@/Auth/db/client";

const DB = new SQLDatabase("auth", {
  migrations: {
    path: "./db/migrations",
    source: "prisma",
  },
});

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: DB.connectionString,
    },
  },
  errorFormat: "pretty",
  log: [
    {
      emit: "event",
      level: "query",
    },
    {
      emit: "stdout",
      level: "error",
    },
    // {
    //   emit: "stdout",
    //   level: "info",
    // },
    {
      emit: "stdout",
      level: "warn",
    },
  ],
});

prisma.$on("error" as never, (event: Prisma.LogEvent) => {
  log.error(`Prisma error: ${event.message}`);
});

prisma.$on("info" as never, (event: Prisma.LogEvent) => {
  log.info(`Prisma info: ${event.message}`);
});

prisma.$on("query" as never, (event: Prisma.QueryEvent) => {
  log.info(`Prisma query: ${event.query}`, {
    params: event.params,
    duration: event.duration + "ms",
  });
});

prisma.$on("warn" as never, (event: Prisma.LogEvent) => {
  log.warn(`Prisma warning: ${event.message}`);
});

export { prisma };
