import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { prisma } from "@/db/connection";
import { getDomainHintByUserEmail } from "@/db/client/sql/getDomainHintByUserEmail";

export const domainHintService = {
  findByEmail: async (email: string) => {
    const hostname = email.split("@")[1];
    log.info("lookup by email or hostname", { email, hostname });

    const result = await prisma.$queryRawTyped(
      getDomainHintByUserEmail(email, hostname),
    );

    if (
      !result ||
      result.length === 0 ||
      result[0].id === null ||
      result[0].domain_hint === null
    ) {
      throw APIError.notFound("No domain hints found");
    }

    return { id: result[0].id, domainHint: result[0].domain_hint };
  },
};
