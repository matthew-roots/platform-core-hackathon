import { defineConfig } from "prisma/config";
import { PrismaPg } from "@prisma/adapter-pg";

export default defineConfig({
  earlyAccess: true,
  schema: "./src/services/db/schema.prisma",
  studio: {
    adapter: async () => {
      console.log("Using DB URL", process.env.CORE_DB_URL);
      return new PrismaPg({ connectionString: process.env.CORE_DB_URL! });
    },
  },
});
