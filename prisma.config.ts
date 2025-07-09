import type { PrismaConfig } from "prisma";
import { PrismaPg } from "@prisma/adapter-pg";

type Env = {
  CORE_DB_URL: string;
};

export default {
  earlyAccess: true,
  schema: "./src/db/schema.prisma",
  studio: {
    adapter: async (env: Env) => {
      console.log("Using DB URL", env.CORE_DB_URL);
      return new PrismaPg({ connectionString: env.CORE_DB_URL });
    },
  },
} satisfies PrismaConfig<Env>;
