import log from "encore.dev/log";
import { SQLDatabase } from "encore.dev/storage/sqldb";
import { Prisma, PrismaClient } from "@/db/client";

const CoreDB = new SQLDatabase("core", {
  migrations: {
    path: "./migrations",
    source: "prisma",
  },
});

// const AuthDB = new SQLDatabase("auth", {
//   migrations: {
//     path: "./migrations",
//     source: "prisma",
//   },
// });

// const TenantDB = new SQLDatabase("tenant", {
//   migrations: {
//     path: "./migrations",
//     source: "prisma",
//   },
// });

// const authPrisma = new PrismaClient({
//   datasources: {
//     db: {
//       url: AuthDB.connectionString,
//     },
//   },
//   errorFormat: "pretty",
//   log: [
//     {
//       emit: "event",
//       level: "query",
//     },
//     {
//       emit: "stdout",
//       level: "error",
//     },
//     // {
//     //   emit: "stdout",
//     //   level: "info",
//     // },
//     {
//       emit: "stdout",
//       level: "warn",
//     },
//   ],
// });

// authPrisma.$on("error" as never, (event: Prisma.LogEvent) => {
//   log.error(`Prisma error: ${event.message}`);
// });

// authPrisma.$on("info" as never, (event: Prisma.LogEvent) => {
//   log.info(`Prisma info: ${event.message}`);
// });

// authPrisma.$on("query" as never, (event: Prisma.QueryEvent) => {
//   log.info(`Prisma query: ${event.query}`, {
//     params: event.params,
//     duration: event.duration + "ms",
//   });
// });

// authPrisma.$on("warn" as never, (event: Prisma.LogEvent) => {
//   log.warn(`Prisma warning: ${event.message}`);
// });

// const tenantPrisma = new PrismaClient({
//   datasources: {
//     db: {
//       url: TenantDB.connectionString,
//     },
//   },
//   errorFormat: "pretty",
//   log: [
//     {
//       emit: "event",
//       level: "query",
//     },
//     {
//       emit: "stdout",
//       level: "error",
//     },
//     // {
//     //   emit: "stdout",
//     //   level: "info",
//     // },
//     {
//       emit: "stdout",
//       level: "warn",
//     },
//   ],
// });
// tenantPrisma.$on("error" as never, (event: Prisma.LogEvent) => {
//   log.error(`Prisma error: ${event.message}`);
// });
// tenantPrisma.$on("info" as never, (event: Prisma.LogEvent) => {
//   log.info(`Prisma info: ${event.message}`);
// });
// tenantPrisma.$on("query" as never, (event: Prisma.QueryEvent) => {
//   log.info(`Prisma query: ${event.query}`, {
//     params: event.params,
//     duration: event.duration + "ms",
//   });
// });
// tenantPrisma.$on("warn" as never, (event: Prisma.LogEvent) => {
//   log.warn(`Prisma warning: ${event.message}`);
// });

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: CoreDB.connectionString,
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
// authPrisma, tenantPrisma };
