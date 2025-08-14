import path from "node:path";
import { defineConfig } from "prisma/config";
import { PrismaPg } from "@prisma/adapter-pg";

export default defineConfig({
  experimental: {
    adapter: true,
    studio: true,
  },
  schema: path.join("db", "schema.prisma"),
  studio: {
    adapter: async () => {
      console.log("Using DB URL", process.env.CORE_DB_URL);
      return new PrismaPg({ connectionString: process.env.CORE_DB_URL! });
    },
  },
  typedSql: {
    path: path.join("db", "queries"),
  },
});
