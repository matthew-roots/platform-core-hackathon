import { SQLDatabase } from "encore.dev/storage/sqldb";
import { PrismaClient } from "./prisma/client";

// Define the same connection string used by Prisma Studio
const WORK_ITEM_DB_URL = "postgresql://platform-core:shadow-d0nnj9t37mcqjv1lhkng@127.0.0.1:9500/work_item?sslmode=disable";

const DB = new SQLDatabase("work_item", {
    migrations: {
        path: "./prisma/migrations",
        source: "prisma",
      },
});

const prisma = new PrismaClient({
  datasources: {
    db: {
      // Use the hardcoded connection string instead of Encore's managed connection
      url: WORK_ITEM_DB_URL,
    },
  },
});

export { prisma };
