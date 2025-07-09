import type { PrismaConfig } from "prisma";
import { PrismaPg } from "@prisma/adapter-pg";

type Env = {
  CORE_DB_URL: string;
};

async function adapter(env: Env) {
  console.log("Using DB URL", env.CORE_DB_URL);
  return new PrismaPg({ connectionString: env.CORE_DB_URL });
}

export default {
  earlyAccess: true,
  schema: "./src/db/schema.prisma",
  // migrate: {
  //   adapter,
  // },
  studio: {
    adapter,
  },
} satisfies PrismaConfig<Env>;
