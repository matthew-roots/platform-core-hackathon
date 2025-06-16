// import log from "encore.dev/log";
import { SQLDatabase } from "encore.dev/storage/sqldb";
import { PrismaClient } from "@/db/client/client";
import { PrismaPg } from "@prisma/adapter-pg";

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
      emit: "stdout",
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
// prisma.$on("error" as never, (event: Prisma.LogEvent) => {
//   log.error(`Prisma error: ${event.message}`);
// });
// prisma.$on("info" as never, (event: Prisma.LogEvent) => {
//   log.info(`Prisma info: ${event.message}`);
// });
// prisma.$on("query" as never, (event: Prisma.QueryEvent) => {
//   log.debug(`Prisma query: ${event.query}`, {
//     params: event.params,
//     duration: event.duration + "ms",
//   });
// });
// prisma.$on("warn" as never, (event: Prisma.LogEvent) => {
//   log.warn(`Prisma warning: ${event.message}`);
// });

export { prisma };
