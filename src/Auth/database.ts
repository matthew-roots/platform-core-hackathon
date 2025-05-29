import { SQLDatabase } from "encore.dev/storage/sqldb";
import { PrismaClient } from "@/Auth/db/client";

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
});

export { prisma };
